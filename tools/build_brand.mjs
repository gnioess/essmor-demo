/** Regenerate the shared, native SVG identity without raster dependencies. */
import fs from 'node:fs';
import { BRAND_SYMBOL_PATHS, BRAND_SYMBOL_PATHS_COMPACT, renderBrandSymbol } from '../src/brand-symbol.mjs';

const root=new URL('../',import.meta.url);
const write=(name,content)=>fs.writeFileSync(new URL(name,root),content+'\n');
write('public/img/essmor-symbol.svg',renderBrandSymbol({className:'brand-mark essmor-infinity',size:48,compact:true}).replace('fill="none"','color="#13263a" fill="none"'));
write('public/favicon.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="28" fill="#0b1523"/><g transform="translate(4 4) scale(.9333)" color="#ece5d6">${BRAND_SYMBOL_PATHS_COMPACT}</g></svg>`);
write('public/img/og.svg',`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b1523"/><stop offset="1" stop-color="#183042"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#bg)"/>
<g transform="translate(800 95) scale(3.7)" color="#acbcad" opacity=".06">${BRAND_SYMBOL_PATHS}</g>
<g transform="translate(64 44) scale(.66)" color="#ece5d6">${BRAND_SYMBOL_PATHS}</g>
<text x="151" y="101" fill="#f4f1e9" font-family="Manrope,DejaVu Sans,sans-serif" font-size="44" font-weight="700" letter-spacing="-2.4">ESS</text>
<text x="76" y="186" fill="#a7b8c5" font-family="Manrope,DejaVu Sans,sans-serif" font-size="13" letter-spacing="3">GINO ESPINOSA / INGENIERÍA + IA APLICADA</text>
<text x="69" y="291" fill="#f2f0e9" font-family="Manrope,DejaVu Sans,sans-serif" font-size="76" font-weight="600" letter-spacing="-3.5">IA aplicada</text>
<text x="71" y="382" fill="#d3a57c" font-family="Fraunces,DejaVu Serif,serif" font-style="italic" font-size="67" letter-spacing="-2">a cada proceso.</text>
<text x="76" y="440" fill="#a7b8c5" font-family="Manrope,DejaVu Sans,sans-serif" font-size="18">Datos, automatización e IA aplicadas a la operación</text>
<path d="M76 490h1048" stroke="#64818e" opacity=".3"/>
<g fill="#91acb4" font-family="Manrope,DejaVu Sans,sans-serif" font-size="14"><text x="76" y="548">PROCESOS</text><text x="326" y="548">IMPLEMENTACIÓN</text><text x="680" y="548">IMPACTO MEDIBLE</text></g>
<path d="m1090 532 24-24m-24 0h24v24" fill="none" stroke="#d3a57c" stroke-width="2"/>
</svg>`);
write('public/img/essmor-symbol-display.svg',renderBrandSymbol({className:'essmor-infinity',size:48}).replace('fill="none"','color="#13263a" fill="none"'));
console.log('ESSMOR · símbolo SVG, favicon y tarjeta social actualizados');
