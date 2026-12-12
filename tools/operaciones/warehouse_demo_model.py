"""Build one exact, deterministic timber-storage scenario from the KAN catalog.

This module does not modify the source inventory. The physical allocation is a
declared synthetic scenario, built in whole pieces before converting to kg with
each original SKU factor. Geometry is supplied by the editable layout blueprint.
"""
from __future__ import annotations

from collections import defaultdict
from copy import deepcopy
from datetime import date
from decimal import Decimal, ROUND_FLOOR
import hashlib
import json
from pathlib import Path
import re


HERE = Path(__file__).resolve().parent
DEFAULT_BLUEPRINT = HERE / "data" / "warehouse-demo-layout.json"
MICRO_KG = Decimal("0.000001")


def _decimal(value, label):
    try:
        number = Decimal(str(value))
    except (ValueError, ArithmeticError) as exc:
        raise ValueError(f"{label}: se esperaba una cantidad numérica.") from exc
    if not number.is_finite() or number < 0:
        raise ValueError(f"{label}: la cantidad debe ser finita y no negativa.")
    return number


def _json_number(value):
    value = Decimal(value)
    return int(value) if value == value.to_integral_value() else float(value)


def _kg(value):
    """Return JSON-safe kg without losing any source precision below microkg."""
    value = Decimal(value)
    quantized = value.quantize(MICRO_KG)
    if value != quantized:
        raise ValueError("La conversión supera la precisión de microkilogramos del almacén.")
    return _json_number(quantized)


def _slot_area(slot):
    direct = {"1G": "n1", "2G": "n2", "3G": "n3", "PC": "pc", "PH": "ph", "AM": "am", "OX": "ox"}
    if slot in direct:
        return direct[slot]
    match = re.fullmatch(r"([12])[CH][1-9]\d*", slot)
    if match:
        return "n" + match.group(1)
    raise ValueError(f"Ubicación no reconocida para la demo: {slot}")


def _valid_slot(slot, counts):
    if slot in {"1G", "2G", "3G", "PC", "PH", "AM", "OX"}:
        return True
    match = re.fullmatch(r"([12][CH])([1-9]\d*)", slot)
    return bool(match and int(match.group(2)) <= counts[match.group(1)])


def split_whole_units(total, weights):
    """Largest remainders, with ties resolved by declared destination order.

    This never fabricates part of a timber piece. In particular zero source
    stock returns zero at every destination and a small positive stock may
    leave a proposed secondary destination empty.
    """
    total = _decimal(total, "Stock del SKU")
    if total != total.to_integral_value():
        raise ValueError("El escenario de madera requiere stock en piezas enteras; revisa el dato de origen.")
    if not weights or any(type(weight) is not int or weight <= 0 for weight in weights) or sum(weights) != 100:
        raise ValueError("Las cuotas del escenario deben ser enteros positivos que sumen 100.")
    exact = [total * Decimal(weight) / 100 for weight in weights]
    result = [int(value.to_integral_value(rounding=ROUND_FLOOR)) for value in exact]
    remaining = int(total) - sum(result)
    order = sorted(range(len(weights)), key=lambda index: (-(exact[index] - result[index]), index))
    for index in order[:remaining]:
        result[index] += 1
    if sum(result) != total:
        raise ValueError("El reparto por piezas no conserva el stock.")
    return result


def _rect_overlap(a, b):
    return (
        min(a[2], b[2]) - max(a[0], b[0]) > 1e-9
        and min(a[3], b[3]) - max(a[1], b[1]) > 1e-9
    )


def _validate_blueprint(blueprint):
    layout = blueprint["layout"]
    counts = layout["counts"]
    for prefix in ("1C", "1H", "2C", "2H"):
        count = counts[prefix]
        if type(count) is not int or not 1 <= count <= 80:
            raise ValueError(f"Cantidad de filas inválida: {prefix}")

    footprints = {}
    model = layout["plantModel"]
    for key in ("n1", "n2", "n3", "patio", "ox", "am"):
        dim, center = layout["dimensions"][key], model["positions"][key]
        length, width = _decimal(dim["largo"], key), _decimal(dim["ancho"], key)
        if not 2 <= length <= 300 or not 2 <= width <= 300:
            raise ValueError(f"Dimensiones inválidas: {key}")
        x, z = Decimal(str(center["x"])), Decimal(str(center["z"]))
        if not x.is_finite() or not z.is_finite():
            raise ValueError(f"Centro inválido: {key}")
        footprints[key] = (float(x - length / 2), float(z - width / 2), float(x + length / 2), float(z + width / 2))
    for index, key in enumerate(footprints):
        for other in list(footprints)[index + 1:]:
            if _rect_overlap(footprints[key], footprints[other]):
                raise ValueError(f"Las huellas de {key} y {other} se superponen.")

    patio = layout["patioPlan"]
    if patio.get("version") != 2 or patio.get("splitAxis") != "x":
        raise ValueError("El escenario requiere dos acopios laterales de Patio v2.")
    length, depth = layout["dimensions"]["patio"]["largo"], layout["dimensions"]["patio"]["ancho"]
    start, width = patio["aisle"]["start"], patio["aisle"]["width"]
    if not 0 <= start < start + width <= length:
        raise ValueError("El pasillo del Patio sale de la huella.")
    yard_rects = []
    for name in ("upper", "lower"):
        zone = patio[name]
        x, z, zone_length, zone_depth = (zone[key] for key in ("x", "z", "largo", "fondo"))
        if not (0 <= x < x + zone_length <= length and 0 <= z < z + zone_depth <= depth):
            raise ValueError(f"El acopio {name} sale de la huella.")
        rect = (x, z, x + zone_length, z + zone_depth)
        if _rect_overlap(rect, (start, 0, start + width, depth)):
            raise ValueError(f"El acopio {name} invade el pasillo.")
        yard_rects.append(rect)
    if _rect_overlap(*yard_rects):
        raise ValueError("Los acopios PC y PH se superponen.")

    # Inter-building routes may meet one another, but must not occupy buildings
    # or storage. PC-PH is inside the bounding patio and checked against its
    # actual two storage rectangles rather than the overall bounding box.
    patio_origin = footprints["patio"][:2]
    storage_rects = {key: rect for key, rect in footprints.items() if key != "patio"}
    for key, rect in zip(("PC", "PH"), yard_rects):
        storage_rects[key] = (rect[0] + patio_origin[0], rect[1] + patio_origin[1], rect[2] + patio_origin[0], rect[3] + patio_origin[1])
    for aisle in model.get("aisles", []):
        x, z, length, depth = (aisle[key] for key in ("x", "z", "l", "d"))
        rect = (x - length / 2, z - depth / 2, x + length / 2, z + depth / 2)
        if length <= 0 or depth <= 0:
            raise ValueError("Un pasillo tiene dimensiones no positivas.")
        for key, storage in storage_rects.items():
            if _rect_overlap(rect, storage):
                raise ValueError(f"El pasillo {aisle['id']} invade {key}.")

    for machine, destinations in blueprint["machinePlans"].items():
        split_whole_units(1, [destination["weight"] for destination in destinations])
        used = set()
        for destination in destinations:
            if not destination["slots"]:
                raise ValueError(f"Faltan filas para {machine}.")
            for slot in destination["slots"]:
                if slot in used or not _valid_slot(slot, counts) or _slot_area(slot) != destination["area"]:
                    raise ValueError(f"Ubicación incompatible en el plan de {machine}: {slot}")
                used.add(slot)
    if layout.get("capacities") or layout.get("physCount"):
        raise ValueError("El escenario no puede inventar capacidades de carga ni conteos físicos.")


def _source_rows(table):
    header = {name: index for index, name in enumerate(table[0])}
    rows = []
    seen = set()
    for raw in table[1:]:
        code = str(raw[header["CODIGO"]])
        if not code or code in seen:
            raise ValueError(f"SKU vacío o duplicado: {code}")
        seen.add(code)
        value = lambda name: raw[header[name]]
        units = _decimal(value("Total stock"), f"{code} unidades")
        factor = _decimal(value("FACTOR"), f"{code} factor")
        if factor <= 0:
            raise ValueError(f"El factor original de {code} debe ser positivo.")
        kg = _decimal(value("KG STOCK"), f"{code} kilos")
        if units * factor != kg:
            raise ValueError(f"El peso de {code} no reconcilia con sus unidades y factor.")
        if sum(_decimal(value(key), f"{code} {key}") for key in ("Stock bod 01", "Stock bod 05", "Stock otras bodegas")) != units:
            raise ValueError(f"Los canales de stock de {code} no reconcilian.")
        last_production = value("ULTIMA PRODUCCION")
        if last_production is not None:
            from datetime import timedelta
            last_production = (date(1899, 12, 30) + timedelta(days=int(last_production))).isoformat()
        rows.append({
            "codigo": code,
            "desc": str(value("DESCRIPCION")),
            "maquina": str(value("Maquina Primaria")),
            "never_out": value("NEVER OUT") or None,
            "kg_stock": _kg(kg),
            "un_stock": _json_number(units),
            "kg_kanban": _kg(_decimal(value("KG KANBAN"), f"{code} Kanban kg")),
            "un_kanban": _json_number(_decimal(value("UN KANBAN"), f"{code} Kanban unidades")),
            "ultima_produccion": last_production,
            "fecha_original": value("ULTIMA PRODUCCION"),
            "calidad": value("CALIDAD") or "",
            "familia": value("Clasificación Prod.3") or "",
            "maquina_primaria": value("Maquina Primaria") or "",
            "maquina_alternativa": value("Maquina Alternativa") or "",
            "espesor": value("ESPESOR"),
            "factor": _json_number(factor),
            "stock_bod_03": value("Stock bod 01"),
            "stock_bod_66": value("Stock bod 05"),
            "stock_otras_bodegas": value("Stock otras bodegas"),
        })
    return rows


def build_demo_scenario(info, table, blueprint_path=DEFAULT_BLUEPRINT):
    """Return the embeddable scenario, including a compatible ``layout``.

    ``rows`` is the full catalog in the warehouse's input-row schema; no date,
    positive-stock or machine filter is applied. ``allocationUnits`` is an
    auditable, whole-piece ledger. ``layout.distributions`` is the runtime's
    kg representation of that exact same ledger.
    """
    blueprint_path = Path(blueprint_path)
    blueprint_bytes = blueprint_path.read_bytes()
    blueprint = json.loads(blueprint_bytes)
    _validate_blueprint(blueprint)
    rows = _source_rows(table)
    layout = deepcopy(blueprint["layout"])
    slot_loads = defaultdict(Decimal)
    by_code = {}
    # Weights and tie order are declared in the blueprint. Sorting by machine,
    # then descending kg, then SKU makes output independent of input row order.
    ordered_rows = sorted(rows, key=lambda row: (row["maquina"], -Decimal(str(row["kg_stock"])), row["codigo"]))
    for row in ordered_rows:
        code, machine = row["codigo"], row["maquina"]
        if machine not in blueprint["machinePlans"]:
            raise ValueError(f"Falta un plan explícito para la máquina {machine}.")
        plan = blueprint["machinePlans"][machine]
        shares = split_whole_units(row["un_stock"], [destination["weight"] for destination in plan])
        allocations = []
        for destination, units in zip(plan, shares):
            if not units:
                continue
            # A destination can cover several rows, but each share of this SKU
            # is placed in one compatible row with the lightest assigned load.
            candidates = destination["slots"]
            slot = min(candidates, key=lambda candidate: (slot_loads[candidate], candidates.index(candidate)))
            kg = Decimal(units) * Decimal(str(row["factor"]))
            slot_loads[slot] += kg
            allocations.append({"slot": slot, "units": units, "kg": _kg(kg)})
        if sum(allocation["units"] for allocation in allocations) != row["un_stock"]:
            raise ValueError(f"El reparto de {code} no conserva sus piezas.")
        if sum(Decimal(str(allocation["kg"])) for allocation in allocations) != Decimal(str(row["kg_stock"])):
            raise ValueError(f"El reparto de {code} no conserva sus kilos.")
        by_code[code] = {"code": code, "machine": machine, "totalUnits": row["un_stock"], "factorKgPerUnit": row["factor"], "allocations": allocations}

    # Stable SKU order also makes the embedded scenario easy to diff and hash.
    ledger = [by_code[code] for code in sorted(by_code)]
    layout["distributions"] = [{
        "code": record["code"],
        # Fixed synthetic quantities remain fixed; a later user-loaded report
        # must not silently turn the demo's synthetic stock into new positions.
        "follow": False,
        "allocations": [{"slot": item["slot"], "kg": item["kg"]} for item in record["allocations"]],
    } for record in ledger if record["allocations"]]
    for machine, plan in blueprint["machinePlans"].items():
        for destination in plan:
            for slot in destination["slots"]:
                if re.fullmatch(r"[12][CH][1-9]\d*", slot):
                    layout["notes"][slot] = f"{machine} · fila de acopio de demostración. Reparto sintético en piezas enteras, con kilos calculados usando el factor original de cada SKU. No expresa una capacidad de carga."

    zone_totals = {zone["key"]: {"sku": set(), "units": 0, "kg": Decimal(0)} for zone in blueprint["zones"]}
    for record in ledger:
        for allocation in record["allocations"]:
            area = _slot_area(allocation["slot"])
            zone_totals[area]["sku"].add(record["code"])
            zone_totals[area]["units"] += allocation["units"]
            zone_totals[area]["kg"] += Decimal(str(allocation["kg"]))
    total_kg = sum(Decimal(str(row["kg_stock"])) for row in rows)
    total_units = sum(Decimal(str(row["un_stock"])) for row in rows)
    assigned_kg = sum(zone["kg"] for zone in zone_totals.values())
    assigned_units = sum(zone["units"] for zone in zone_totals.values())
    if assigned_kg != total_kg or assigned_units != total_units:
        raise ValueError("Las zonas no conservan el inventario completo.")
    zones = [{**zone, "sku": len(zone_totals[zone["key"]]["sku"]), "units": zone_totals[zone["key"]]["units"], "kg": _kg(zone_totals[zone["key"]]["kg"])} for zone in blueprint["zones"]]
    summary = {
        "skuCount": len(rows),
        "stockSkuCount": sum(row["kg_stock"] > 0 for row in rows),
        "zeroSkuCount": sum(row["kg_stock"] == 0 for row in rows),
        "machineCount": len({row["maquina"] for row in rows}),
        "totalUnits": _json_number(total_units),
        "totalKg": _kg(total_kg),
        "assignedUnits": assigned_units,
        "assignedKg": _kg(assigned_kg),
        "pendingUnits": 0,
        "pendingKg": 0,
        "occupiedRows": sum(bool(kg) and bool(re.fullmatch(r"[12][CH][1-9]\d*", slot)) for slot, kg in slot_loads.items()),
        "segregatedKg": _kg(zone_totals["ox"]["kg"]),
        "zones": zones,
    }
    payload = {
        "version": 1,
        "id": blueprint["id"],
        "name": blueprint["name"],
        "synthetic": True,
        "source": {
            "inventory": info["canonicalSource"],
            "inventorySha256": info["canonicalSha256"],
            "tableSha256": info["sha256"],
            "asOf": info["asOf"],
            "layout": "tools/operaciones/data/warehouse-demo-layout.json",
            "layoutSha256": hashlib.sha256(blueprint_bytes).hexdigest(),
            "geometry": layout["plantModel"]["source"],
        },
        "rows": rows,
        "layout": layout,
        "allocationUnits": ledger,
        "machinePlans": deepcopy(blueprint["machinePlans"]),
        "summary": summary,
        "assumptions": list(blueprint["assumptions"]),
    }
    serial = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()
    payload["sha256"] = hashlib.sha256(serial).hexdigest()
    return payload
