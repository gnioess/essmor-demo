#!/usr/bin/env python3
"""Static integrity checks for ESSMOR. No browser, network or third-party packages.

Usage: python tools/validate_site.py [--site-root dist] [--standalone FILE]
Checks emitted HTML and referenced local files rather than template string shape.
This does not certify visual appearance or real-browser interaction behaviour.
"""
from __future__ import annotations

import argparse
import base64
from collections import Counter
from dataclasses import dataclass, field
import hashlib
from html.parser import HTMLParser
import io
import json
import math
from pathlib import Path
import re
import shutil
import subprocess
import sys
from urllib.parse import unquote, urljoin, urlsplit
import zipfile


ROOT = Path(__file__).resolve().parents[1]
VOID = set('area base br col embed hr img input link meta param source track wbr'.split())
JSON_TYPES = {'application/json', 'application/ld+json', 'importmap', 'speculationrules'}


@dataclass
class Node:
    tag: str
    attrs: dict
    line: int = 0
    parent: 'Node | None' = None
    children: list = field(default_factory=list)

    def has_class(self, name):
        return name in self.attrs.get('class', '').split()

    def descendants(self, tag=None, cls=None):
        found = []
        for child in self.children:
            if isinstance(child, Node):
                if (tag is None or child.tag == tag) and (cls is None or child.has_class(cls)):
                    found.append(child)
                found.extend(child.descendants(tag, cls))
        return found

    def text(self, visible=False):
        if visible and (self.tag in ('script', 'style') or self.attrs.get('aria-hidden') == 'true'):
            return ''
        return ''.join(c.text(visible) if isinstance(c, Node) else c for c in self.children)

    def in_closed_dialog(self):
        node = self
        while node:
            if node.tag == 'dialog' and 'open' not in node.attrs:
                return True
            node = node.parent
        return False


class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.root = Node('#document', {})
        self.stack = [self.root]
        self.nodes = []
        self.nested_links = []
        self.feed(text)
        self.close()
        self.ids = {n.attrs['id']: n for n in self.nodes if 'id' in n.attrs}

    def handle_starttag(self, tag, attrs):
        node = Node(tag, dict(attrs), self.getpos()[0], self.stack[-1])
        if tag == 'a' and any(n.tag == 'a' for n in self.stack):
            self.nested_links.append(node)
        self.stack[-1].children.append(node)
        self.nodes.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                self.stack = self.stack[:i]
                return

    def handle_data(self, data):
        self.stack[-1].children.append(data)

    def all(self, tag=None, cls=None):
        return [n for n in self.nodes if (tag is None or n.tag == tag) and (cls is None or n.has_class(cls))]


def number(text):
    match = re.search(r'-?\d+(?:[.,]\d+)?', text.replace('\u00a0', ' '))
    return float(match[0].replace(',', '.')) if match else None


def localized_number(text, lang):
    match = re.search(r'[-−+]?\d[\d.,\u00a0\u202f ]*', text)
    if not match:
        return None
    value = re.sub(r'[\s\u00a0\u202f]', '', match[0]).replace('−', '-')
    value = value.replace(',', '') if lang == 'en' else value.replace('.', '').replace(',', '.')
    try:
        return float(value)
    except ValueError:
        return None


class Audit:
    def __init__(self, site_root):
        self.site_root = site_root.resolve()
        self.findings = []
        self.checks = Counter()
        self.docs = {}
        self.script_hashes = set()
        self.origins = set()
        self.node = shutil.which('node')
        self.catalog = []
        self.finance_snapshot = None
        self.finance_snapshot_attempted = False
        self.ai_catalog = []
        self.ai_catalog_attempted = False

    def check(self, ok, category, file, detail, severity='error'):
        self.checks[category] += 1
        if not ok:
            self.findings.append({'severity': severity, 'check': category, 'file': str(file), 'detail': detail})

    def project_catalog(self):
        """Use the editable content catalog to detect missing or stale built routes."""
        if not self.node:
            self.check(False, 'project-catalog', 'src/content.mjs', 'Node.js unavailable; project catalog cannot be read.')
            return
        code = """import {T} from './src/content.mjs';
process.stdout.write(JSON.stringify(Object.values(T).map(({lang,home,projBase,projects})=>({
 lang,home,projects:projects.map(({slug,demo,title,img})=>({slug,demo,title,img,route:projBase+'/'+slug+'/'}))
}))));"""
        result = subprocess.run([self.node, '--input-type=module', '-e', code], cwd=ROOT, capture_output=True, text=True, timeout=30)
        self.check(result.returncode == 0, 'project-catalog', 'src/content.mjs', result.stderr.strip()[:1200])
        if result.returncode:
            return
        try:
            self.catalog = json.loads(result.stdout)
        except ValueError as error:
            self.check(False, 'project-catalog', 'src/content.mjs', f'Invalid catalog JSON: {error}')
            return
        self.check({entry['lang'] for entry in self.catalog} == {'es', 'en'} and len(self.catalog) == 2, 'project-catalog', 'src/content.mjs', 'Expected one source catalog per supported language.')
        required = {'operaciones', 'almacen', 'planta-3d', 'finanzas'}
        for entry in self.catalog:
            slugs = [project['slug'] for project in entry['projects']]
            self.check(required.issubset(slugs) and len(slugs) == len(set(slugs)), 'project-catalog', entry['lang'], 'Catalog must include each of the four published experiences once.')
        if len(self.catalog) == 2:
            self.check({p['slug'] for p in self.catalog[0]['projects']} == {p['slug'] for p in self.catalog[1]['projects']}, 'project-catalog', 'src/content.mjs', 'Supported languages expose different project sets.')

    def project_configuration(self, doc, lang, name):
        expected = next((entry for entry in self.catalog if entry['lang'] == lang), None)
        if expected is None:
            return
        config = doc.ids.get('essmor-config')
        self.check(config is not None, 'project-configuration', name, 'Page is missing its experience configuration.')
        if config is None:
            return
        try:
            config = json.loads(config.text())
        except ValueError:
            return  # The embedded-JSON check reports the parse failure.
        expected_demos = {p['slug']: {'url': p['demo'], 'title': p['title'], 'img': p.get('img')} for p in expected['projects']}
        self.check(config.get('demos') == expected_demos, 'project-configuration', name, 'Published experience URLs or titles differ from the source catalog.')
        frame_slugs = [n.attrs.get('data-frame') for n in doc.all('iframe') if 'data-frame' in n.attrs]
        tab_slugs = [n.attrs.get('data-demo-switch') for n in doc.all('button') if 'data-demo-switch' in n.attrs]
        self.check(set(frame_slugs) == set(expected_demos) and len(frame_slugs) == len(expected_demos), 'project-configuration', name, 'Dialog frames do not cover each declared experience once.')
        self.check(set(tab_slugs) == set(expected_demos) and len(tab_slugs) == len(expected_demos), 'project-configuration', name, 'Dialog tabs do not cover each declared experience once.')

    def ai_implementation(self, doc, lang, name):
        """Verify the proposed AI map and its case extensions in both languages.

        These checks preserve source/content agreement and the visible availability
        boundary. They do not imply an AI service is connected or validate a model.
        """
        catalog = next((entry for entry in self.catalog if entry['lang'] == lang), None)
        if not catalog:
            return
        name = Path(name)
        home_name = Path(catalog['home'].lstrip('/')) / 'index.html'
        project = next((item for item in catalog['projects'] if Path(item['route'].lstrip('/')) / 'index.html' == name), None)
        if name != home_name and project is None:
            return
        if not self.ai_catalog_attempted:
            self.ai_catalog_attempted = True
            if not self.node:
                self.check(False, 'ai-source-catalog', name, 'Node.js unavailable; proposed-process source cannot be read.')
                return
            code = "import {AI_PROCESSES} from './src/ai-processes.mjs'; process.stdout.write(JSON.stringify(AI_PROCESSES));"
            result = subprocess.run([self.node, '--input-type=module', '-e', code], cwd=ROOT, capture_output=True, text=True, timeout=30)
            self.check(result.returncode == 0, 'ai-source-catalog', name, result.stderr.strip()[:1200])
            if result.returncode:
                return
            try:
                self.ai_catalog = json.loads(result.stdout)
            except ValueError as error:
                self.check(False, 'ai-source-catalog', name, f'Invalid AI process catalog: {error}')
                return
            expected = {'operaciones': 'operaciones', 'finanzas': 'finanzas', 'logistica': 'almacen', 'proyectos': 'planta-3d', 'comercial': None, 'personas': None, 'documentos': None}
            self.check(len(self.ai_catalog) == 7 and {item['id']: item.get('demo') for item in self.ai_catalog} == expected, 'ai-source-catalog', name, 'Expected seven distinct process areas, four analytical demo mappings and three proposed pilots.')
        if not self.ai_catalog:
            return

        def texts(parent, tag=None, cls=None):
            return [node.text().strip() for node in parent.descendants(tag, cls)]

        if project is not None:
            extensions = doc.all(cls='case-ai-extension')
            process = next((item for item in self.ai_catalog if item.get('demo') == project['slug']), None)
            self.check(len(extensions) == 1 and process is not None, 'ai-case-extension', name, 'Every analytical case needs one mapped AI implementation proposal.')
            if len(extensions) != 1 or process is None:
                return
            extension, item = extensions[0], process[lang]
            marker = 'Implementation proposal' if lang == 'en' else 'Propuesta de implementación'
            self.check(texts(extension, 'p', 'eyebrow') == [marker], 'ai-proposed-availability', name, 'The case extension is not clearly labelled as an implementation proposal.')
            self.check(texts(extension, 'p', 'case-demo-note') == [item['baseCopy']], 'ai-proposed-availability', name, 'The case must explain the available analytical base and the integration still to implement.')
            stages = extension.descendants('li')
            expected_stages = [' · '.join(item['sources']), item['application'], item['deliverable'], item['kpi']]
            self.check(len(stages) == 4 and [texts(stage, 'p') for stage in stages] == [[value] for value in expected_stages], 'ai-case-extension', name, 'Sources, proposed assistance, pilot output and evaluation criteria differ from the corresponding process and language.')
            links = extension.descendants('a')
            self.check(len(links) == 1 and links[0].attrs.get('href') == catalog['home'] + '#contacto' and not links[0].has_class('js-demo'), 'ai-case-contact', name, 'The proposed implementation must link to contact in the current language.')
            self.check(not extension.descendants('button') and not extension.descendants('iframe'), 'ai-proposed-availability', name, 'A proposed case must not expose an apparent live AI control.')
            return

        sections = [node for node in doc.all('section') if node.attrs.get('id') == 'procesos']
        self.check(len(sections) == 1, 'ai-map-presence', name, 'The home page must contain one process map with #procesos.')
        if len(sections) != 1:
            return
        section = sections[0]
        lists = section.descendants(cls='ai-process-tabs')
        panels = section.descendants(cls='ai-process-panel')
        buttons = [node for node in section.descendants('button') if 'data-ai-process' in node.attrs]
        slugs = [item['id'] for item in self.ai_catalog]
        self.check(len(lists) == 1 and lists[0].attrs.get('role') == 'tablist' and bool(lists[0].attrs.get('aria-label')), 'ai-map-navigation', name, 'The process selector needs one named tablist.')
        self.check([button.attrs['data-ai-process'] for button in buttons] == slugs and len(panels) == len(slugs), 'ai-map-navigation', name, 'The emitted map does not contain the seven source areas in order.')
        nav_links = [link for nav in doc.all(cls='nav') for link in nav.descendants('a')]
        self.check(any(link.attrs.get('href') in ('#procesos', catalog['home'] + '#procesos') for link in nav_links), 'ai-map-navigation', name, 'Primary navigation does not reach the process map.')
        scope = ' '.join(texts(section, cls='ai-scope-note')).lower()
        required_scope = ('current demos', 'proposed extensions', 'connected sources', 'integrated model', 'performance validation') if lang == 'en' else ('demos actuales', 'extensiones propuestas', 'conectar fuentes', 'integrar un modelo', 'validar su desempeño')
        self.check(all(phrase in scope for phrase in required_scope), 'ai-proposed-availability', name, 'The map must separate working demos from proposed AI and explain the pending connection, integration and validation.')
        for index, process in enumerate(self.ai_catalog):
            slug, item = process['id'], process[lang]
            tab = next((button for button in buttons if button.attrs.get('data-ai-process') == slug), None)
            panel = next((node for node in panels if node.attrs.get('id') == 'ai-panel-' + slug), None)
            label = f'{name}#{slug}'
            self.check(tab is not None and panel is not None, 'ai-map-panel', label, 'Missing process selector or corresponding content panel.')
            if tab is None or panel is None:
                continue
            self.check(tab.attrs.get('id') == 'ai-tab-' + slug and tab.attrs.get('role') == 'tab' and tab.attrs.get('aria-controls') == panel.attrs.get('id') and panel.attrs.get('role') == 'tabpanel' and panel.attrs.get('aria-labelledby') == tab.attrs.get('id'), 'ai-map-panel', label, 'Tab and panel roles or reciprocal accessible references disagree.')
            self.check(tab.attrs.get('aria-selected') == str(index == 0).lower() and tab.attrs.get('tabindex') == ('0' if index == 0 else '-1') and ('hidden' in panel.attrs) == (index != 0) and panel.attrs.get('tabindex') == '0', 'ai-map-panel', label, 'Initial selection, keyboard entry or panel visibility is inconsistent.')
            self.check(texts(tab, 'strong') == [item['name']] and texts(tab, 'small') == [item['short']] and texts(panel, 'h3') == [item['title']] and texts(panel, 'p', 'ai-panel-objective') == [item['objective']], 'ai-map-localization', label, 'Area name, title or objective differs from the matching language and source area.')
            flows = panel.descendants(cls='ai-flow-step')
            sources = [source.text().strip() for group in panel.descendants(cls='ai-source-list') for source in group.descendants('li')]
            self.check(len(flows) == 3 and sources == item['sources'] and texts(flows[1], 'p') == [item['application']] and texts(flows[2], 'p') == [item['deliverable']] and [texts(criterion, 'p') for criterion in panel.descendants(cls='ai-success-criterion')] == [[item['kpi']]], 'ai-map-content', label, 'The panel must contain its sources, proposed application, output and evaluation criteria.')
            marker = 'AI · proposed extension' if lang == 'en' else 'IA · por implementar'
            grounding = panel.descendants(cls='ai-panel-grounding')
            self.check(texts(panel, cls='ai-proposed-tag') == [marker] and len(grounding) == 1 and texts(grounding[0], 'p') == [item['baseCopy']], 'ai-proposed-availability', label, 'Every area must label the proposal and explain its actual starting point.')
            links = [link for group in grounding for link in group.descendants('a')]
            if process.get('demo'):
                demo = next((case for case in catalog['projects'] if case['slug'] == process['demo']), None)
                expected_href = (demo['demo'] + ('?lang=en' if lang == 'en' else '')) if demo else None
                self.check(len(links) == 1 and expected_href is not None and links[0].attrs.get('href') == expected_href and links[0].attrs.get('data-demo') == process['demo'] and links[0].has_class('js-demo'), 'ai-map-links', label, 'The available analytical foundation must link to its declared demo in the matching language.')
            else:
                self.check(len(links) == 1 and links[0].attrs.get('href') == '#contacto' and not links[0].has_class('js-demo') and 'data-demo' not in links[0].attrs and 'contacto' in doc.ids, 'ai-map-links', label, 'An unimplemented pilot must offer the real contact anchor.')

    def document(self, path):
        path = path.resolve()
        if path not in self.docs:
            self.docs[path] = Document(path.read_text(encoding='utf-8'))
        return self.docs[path]

    def route(self, file):
        route = '/' + file.relative_to(self.site_root).as_posix()
        return route[:-10] if route.endswith('index.html') else route

    def resolve(self, href, file, origin):
        if not href or href.startswith(('data:', 'blob:', 'mailto:', 'tel:', 'javascript:')):
            return None
        url = urlsplit(urljoin(origin + self.route(file), href))
        if url.scheme not in ('http', 'https') or url.netloc != urlsplit(origin).netloc:
            if url.netloc:
                self.origins.add(url.scheme + '://' + url.netloc)
            return None
        local = self.site_root / unquote(url.path).lstrip('/')
        if local.is_dir() or url.path.endswith('/'):
            local /= 'index.html'
        if not local.exists() and not local.suffix:
            local /= 'index.html'
        return local, unquote(url.fragment)

    def syntax(self, code, file, module=False):
        digest = hashlib.sha256(code.encode()).hexdigest()
        if digest in self.script_hashes:
            return
        self.script_hashes.add(digest)
        if not self.node:
            self.check(False, 'javascript-syntax', file, 'Node.js unavailable; syntax not verified.')
            return
        result = subprocess.run([self.node, '--check', '--input-type=' + ('module' if module else 'commonjs')], input=code, text=True, capture_output=True, timeout=30)
        self.check(result.returncode == 0, 'javascript-syntax', file, result.stderr.strip()[:1200])

    def page(self, file):
        doc = self.document(file)
        name = file.relative_to(self.site_root)
        html = doc.all('html')
        lang = html[0].attrs.get('lang') if html else ''
        self.check(lang in ('es', 'en'), 'page-language', name, 'Missing or unsupported html[lang].')
        self.check(len(doc.all('h1')) == 1, 'document-landmarks', name, 'Expected exactly one h1.')
        self.check(len(doc.all('main')) == 1 and 'main' in doc.ids, 'document-landmarks', name, 'Expected one main landmark and a #main skip-link target.')
        self.check(bool(doc.all('title')) and bool(doc.all('title')[0].text().strip()), 'page-metadata', name, 'Missing page title.')
        self.check(any(n.attrs.get('name') == 'viewport' for n in doc.all('meta')), 'page-metadata', name, 'Missing viewport metadata.')
        self.check(not doc.nested_links, 'html-semantics', name, 'Nested anchor elements found.')
        counts = Counter(n.attrs['id'] for n in doc.nodes if 'id' in n.attrs)
        self.check(all(v == 1 for v in counts.values()), 'unique-ids', name, 'Duplicate IDs: ' + ', '.join(k for k, v in counts.items() if v > 1))
        canonical = next((n.attrs.get('href', '') for n in doc.all('link') if n.attrs.get('rel') == 'canonical'), '')
        parsed = urlsplit(canonical)
        origin = parsed.scheme + '://' + parsed.netloc
        self.check(parsed.scheme == 'https' and bool(parsed.netloc), 'canonical', name, 'Missing absolute HTTPS canonical URL.')
        if file.name != '404.html':
            self.check(parsed.path == self.route(file), 'canonical', name, 'Canonical route differs from the emitted page route.')
        for node in doc.nodes:
            label = f'{name}:{node.line} <{node.tag}>'
            for attr in ('aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-owns', 'aria-activedescendant', 'for'):
                for ref in (node.attrs.get(attr) or '').split():
                    self.check(ref in doc.ids, 'accessible-references', label, f'{attr} points to missing #{ref}.')
            if node.tag == 'img':
                self.check('alt' in node.attrs, 'image-alternatives', label, 'Image is missing alt text.')
            if node.tag == 'iframe':
                self.check(bool(node.attrs.get('title', '').strip()), 'frame-titles', label, 'Iframe is missing an accessible title.')
            if node.tag in ('button', 'a'):
                accessible = node.attrs.get('aria-label', '') or node.text(visible=True).strip()
                accessible += ''.join(x.attrs.get('alt', '') for x in node.descendants('img'))
                accessible += ''.join(doc.ids[x].text() for x in node.attrs.get('aria-labelledby', '').split() if x in doc.ids)
                self.check(bool(accessible.strip()), 'control-labels', label, 'Interactive element has no accessible name.')
            href = node.attrs.get('href', '')
            if href.startswith(('tel:', 'https://wa.me/')):
                # Only the author's published contact number is allowed (decision recorded in README).
                allowed = href.startswith(('tel:+56975339514', 'https://wa.me/56975339514'))
                self.check(allowed, 'brief-privacy', label, 'Telephone/WhatsApp link must use the published contact number.')
            for attr in ('href', 'src', 'poster', 'data-src'):
                href = node.attrs.get(attr)
                if not href:
                    continue
                self.check(not href.startswith('javascript:'), 'link-integrity', label, 'javascript: URL found.')
                resolved = self.resolve(href, file, origin)
                if resolved is None:
                    continue
                target, fragment = resolved
                self.check(target.is_file(), 'local-resources', label, f'{attr}={href!r} resolves to missing {target}.')
                if target.is_file() and fragment and target.suffix == '.html':
                    self.check(fragment in self.document(target).ids, 'fragment-targets', label, f'{href!r} points to a missing fragment.')
                if node.tag == 'script' and attr == 'src' and target.is_file():
                    self.syntax(target.read_text(encoding='utf-8'), target.relative_to(self.site_root), node.attrs.get('type') == 'module')
            if node.tag == 'script' and 'src' not in node.attrs:
                typ = node.attrs.get('type', '')
                if typ in JSON_TYPES:
                    try:
                        json.loads(node.text())
                        self.check(True, 'embedded-json', label, '')
                    except ValueError as error:
                        self.check(False, 'embedded-json', label, str(error))
                elif typ in ('', 'module', 'text/javascript', 'application/javascript'):
                    self.syntax(node.text(), label, typ == 'module')
            if node.attrs.get('role') == 'tablist':
                tabs = [n for n in node.descendants() if n.attrs.get('role') == 'tab']
                active = [n for n in tabs if n.attrs.get('aria-selected') == 'true']
                self.check(len(active) == 1 or (node.in_closed_dialog() and len(active) == 0), 'tab-initial-state', label, 'Visible tablist must have exactly one selected tab.')
                for tab in tabs:
                    selected = tab.attrs.get('aria-selected') == 'true'
                    self.check(tab.attrs.get('tabindex') == ('0' if selected else '-1'), 'tab-keyboard-entry', label, 'Roving tab index is inconsistent with selection.')
        for future in doc.all(cls='future'):
            self.check(not future.descendants('button') and not future.descendants('a'), 'honest-availability', name, 'Unpublished demonstration contains actionable controls.')
        alternate = [n for n in doc.all('link') if n.attrs.get('rel') == 'alternate' and n.attrs.get('hreflang') in ('es', 'en')]
        self.check({n.attrs['hreflang'] for n in alternate} == {'es', 'en'}, 'language-navigation', name, 'Both language alternatives must exist.')
        for node in alternate:
            resolved = self.resolve(node.attrs.get('href'), file, origin)
            if resolved and resolved[0].is_file():
                alternate_doc = self.document(resolved[0])
                tags = alternate_doc.all('html')
                self.check(bool(tags) and tags[0].attrs.get('lang') == node.attrs['hreflang'], 'language-navigation', name, 'hreflang does not match the linked document language.')
        for switch in doc.all('a', 'lang'):
            destination = self.resolve(switch.attrs.get('href'), file, origin)
            if destination and destination[0].is_file():
                target_doc = self.document(destination[0])
                target_lang = target_doc.all('html')[0].attrs.get('lang')
                self.check(target_lang != lang and switch.attrs.get('hreflang') == target_lang, 'language-switcher', name, 'Visible language switcher does not lead to the other language.')
                target_switches = target_doc.all('a', 'lang')
                if target_switches and file.name != '404.html':
                    return_path = self.resolve(target_switches[0].attrs.get('href'), destination[0], origin)
                    self.check(bool(return_path) and return_path[0].resolve() == file.resolve(), 'language-switcher', name, 'Switching language twice does not return to the same page.')
        self.project_configuration(doc, lang, name)
        self.ai_implementation(doc, lang, name)
        self.chart(doc, lang, name)
        self.finance_chart(doc, lang, name)

    def chart(self, doc, lang, name):
        charts = [chart for preview in doc.all(cls='operations-preview') for chart in preview.descendants(cls='chart-data')]
        if not charts:
            return
        data = json.loads((self.site_root / 'data/showcase.json').read_text())
        rows = [r for chart in charts for r in chart.descendants('tr') if r.descendants('td')]
        self.check(len(rows) == len(data['monthlyOee']), 'chart-table-series', name, 'Table length differs from source series.')
        for row, record in zip(rows, data['monthlyOee']):
            cells = row.descendants('td')
            for cell, key in zip(cells, ('oeePct', 'targetPct')):
                got = number(cell.text())
                self.check(got is not None and abs(got - record[key]) <= .051, 'chart-table-series', name, f'Table differs from source {record["month"]} {key}: {got}.')
        for svg in doc.all('svg', 'oee-chart') + doc.all('svg', 'sparkline'):
            titles = [t.text() for c in svg.descendants('circle') for t in c.descendants('title')]
            self.check(len(titles) == len(data['monthlyOee']), 'chart-point-series', name, 'Chart point count differs from source series.')
            for title, record in zip(titles, data['monthlyOee']):
                got = number(title)
                self.check(got is not None and abs(got - record['oeePct']) <= .051, 'chart-point-series', name, f'Chart tooltip differs from source {record["month"]}.')
            bounds = [float(v) for v in svg.attrs.get('viewbox', '').split()]
            if len(bounds) == 4:
                for circle in svg.descendants('circle'):
                    x, y = float(circle.attrs.get('cx', 0)), float(circle.attrs.get('cy', 0))
                    self.check(bounds[0] <= x <= bounds[0] + bounds[2] and bounds[1] <= y <= bounds[1] + bounds[3], 'chart-visible-range', name, 'A chart point lies outside the SVG viewBox.')
            annotation_values = [float(x.replace(',', '.')) for x in re.findall(r'\d+(?:[.,]\d+)?', svg.attrs.get('aria-label', ''))]
            for expected in (data['monthlyOee'][0]['oeePct'], data['monthlyOee'][-1]['oeePct']):
                self.check(any(abs(v - expected) < .051 for v in annotation_values), 'chart-accessible-series', name, 'Chart accessible description contains stale series endpoints.')

    def finance_chart(self, doc, lang, name):
        previews = doc.all(cls='finance-preview')
        if not previews:
            return
        if not self.finance_snapshot_attempted:
            self.finance_snapshot_attempted = True
            if not self.node:
                self.check(False, 'finance-source', name, 'Node.js unavailable; financial presentation cannot be compared with the model.')
                return
            code = """import fs from 'node:fs'; import './tools/finanzas/model.js';
const data=JSON.parse(fs.readFileSync('tools/finanzas/data.json','utf8'));
const dashboard=FinanceModel.dashboard(data,'ytd');
process.stdout.write(JSON.stringify({meta:data.meta,actual:dashboard.actual,
 monthly:dashboard.monthly.map(({month,actual,budget})=>({month,actual:actual.ebitda,budget:budget.ebitda})),
 npv:FinanceModel.project(data.projectDefault).npv}));"""
            result = subprocess.run([self.node, '--input-type=module', '-e', code], cwd=ROOT, capture_output=True, text=True, timeout=30)
            self.check(result.returncode == 0, 'finance-source', name, result.stderr.strip()[:1200])
            if result.returncode == 0:
                self.finance_snapshot = json.loads(result.stdout)
        data = self.finance_snapshot
        if data is None:
            return
        self.check(data['meta']['synthetic'] is True and data['meta']['unit'] == 'MMCLP', 'finance-source', name, 'Financial preview requires explicit synthetic data in millions of CLP.')
        for preview in previews:
            metrics = [value for block in preview.descendants(cls='finance-metrics') for value in block.descendants('strong')]
            expected_metrics = [data['actual']['revenue'], data['actual']['ebitda'], data['actual']['ebitdaMargin'] * 100]
            self.check(len(metrics) == len(expected_metrics), 'finance-preview-metrics', name, 'Financial preview does not contain all three expected business metrics.')
            for index, (metric, expected) in enumerate(zip(metrics, expected_metrics)):
                value = localized_number(metric.text(), lang)
                tolerance = .051 if index == 2 else .501
                self.check(value is not None and abs(value - expected) <= tolerance, 'finance-preview-metrics', name, 'Financial preview metric differs from the common model beyond presentation rounding.')
            npv_nodes = [value for block in preview.descendants(cls='finance-investment-value') for value in block.descendants('strong')]
            self.check(len(npv_nodes) == 1 and localized_number(npv_nodes[0].text(), lang) is not None and abs(localized_number(npv_nodes[0].text(), lang) - data['npv']) <= .051, 'finance-preview-metrics', name, 'Preview investment NPV differs from the baseline project model.')
            rows = [row for disclosure in preview.descendants(cls='chart-data') for row in disclosure.descendants('tr') if row.descendants('td')]
            self.check(len(rows) == len(data['monthly']), 'finance-chart-table', name, 'Financial table has a different number of months from the model.')
            for row, expected in zip(rows, data['monthly']):
                values = row.descendants('td')
                self.check(len(values) == 2, 'finance-chart-table', name, 'Financial table must contain actual and budget values for each month.')
                for cell, key in zip(values, ('actual', 'budget')):
                    value = localized_number(cell.text(), lang)
                    self.check(value is not None and abs(value - expected[key]) <= .051, 'finance-chart-table', name, f'Financial table differs from the model for {expected["month"]} {key}.')
            charts = preview.descendants('svg', 'finance-chart')
            self.check(len(charts) == 1, 'finance-chart-series', name, 'Expected one monthly financial chart.')
            for chart in charts:
                bars, circles = chart.descendants('rect', 'finance-bar'), chart.descendants('circle')
                self.check(len(bars) == len(circles) == len(data['monthly']), 'finance-chart-series', name, 'Financial chart marks differ from the model month count.')
                bounds = [float(value) for value in chart.attrs.get('viewbox', '').split()]
                for marks, key in ((bars, 'actual'), (circles, 'budget')):
                    for mark, expected in zip(marks, data['monthly']):
                        titles = mark.descendants('title')
                        value = localized_number(titles[0].text(), lang) if titles else None
                        self.check(value is not None and abs(value - expected[key]) <= .051, 'finance-chart-series', name, f'Financial chart title differs from {expected["month"]} {key}.')
                        if len(bounds) == 4:
                            x, y = float(mark.attrs.get('x', mark.attrs.get('cx', 0))), float(mark.attrs.get('y', mark.attrs.get('cy', 0)))
                            width, height = float(mark.attrs.get('width', 0)), float(mark.attrs.get('height', 0))
                            self.check(all(math.isfinite(v) for v in (x, y, width, height)) and width >= 0 and height >= 0 and bounds[0] <= x <= x + width <= bounds[0] + bounds[2] and bounds[1] <= y <= y + height <= bounds[1] + bounds[3], 'finance-chart-range', name, 'Financial chart mark lies outside its SVG viewBox or has invalid geometry.')

    def dataset(self):
        file = self.site_root / 'data/showcase.json'
        self.check(file.is_file(), 'dataset-source', 'data/showcase.json', 'Published showcase dataset is missing.')
        if not file.is_file():
            return
        data = json.loads(file.read_text())
        source = ROOT / data['provenance']['file']
        self.check(data.get('synthetic') is True and data.get('plantName') == 'ESS', 'synthetic-context', file.name, 'Fictional context is not explicit or plant name differs from the brief.')
        self.check(source.is_file(), 'dataset-source', file.name, 'Referenced provenance source does not exist.')
        if source.is_file():
            self.check(hashlib.sha256(source.read_bytes()).hexdigest() == data['provenance']['sha256'], 'dataset-provenance', file.name, 'Source SHA-256 does not match the provenance record.')
            upstream = json.loads(source.read_text())
            self.check(data['asOf'] == upstream['META']['fecha'] and data['partialLastMonth'] == upstream['META']['parcial'], 'dataset-traceability', file.name, 'The extraction date or partial-month flag differs from the source.')
            self.check(len(data['monthlyOee']) == len(upstream['META']['oeePl']), 'dataset-traceability', file.name, 'Published OEE series has a different length from the original model.')
            for published, original in zip(data['monthlyOee'], upstream['META']['oeePl']):
                self.check(published['month'] == original['mes'] and math.isclose(published['oeePct'], 100 * original['oee']) and math.isclose(published['targetPct'], 100 * original['meta']), 'dataset-traceability', file.name, f'Source series mismatch for {published["month"]}.')
            for machine in data['machines']:
                original = upstream['D'].get(machine['code'])
                self.check(original is not None, 'dataset-traceability', file.name, f'Unknown machine code {machine["code"]}.')
                if original:
                    self.check(machine['name'] == original['name'] and math.isclose(machine['productionKg'], original['prod']) and math.isclose(machine['scrapKg'], original['chat']), 'dataset-traceability', file.name, f'Machine identity or quantities differ from source for {machine["code"]}.')
            records = [dict(zip(upstream['KAN']['cols'], row)) for row in upstream['KAN']['rows']]
            eligible = [row for row in records if row['ku'] > 0]
            stock_kg = sum(row['su'] * row['fx'] for row in eligible)
            target_kg = sum(row['ku'] * row['fx'] for row in eligible)
            self.check(data['inventory']['skuCount'] == len(records) and data['inventory']['targetedSkuCount'] == len(eligible), 'dataset-traceability', file.name, 'Published SKU counts differ from the inventory source.')
            self.check(math.isclose(data['inventory']['stockWithTargetKg'], stock_kg, abs_tol=.011) and math.isclose(data['inventory']['targetKg'], target_kg, abs_tol=.011), 'dataset-traceability', file.name, 'Published inventory kg differ from the documented SKU conversion.')
        metrics, machines, monthly, inv = data['metrics'], data['machines'], data['monthlyOee'], data['inventory']
        self.check(len(machines) == metrics['machineCount'], 'metric-consistency', file.name, 'Machine count differs from machine records.')
        for key in ('productionKg', 'scrapKg'):
            self.check(math.isclose(sum(m[key] for m in machines), metrics[key], abs_tol=.1), 'metric-consistency', file.name, f'Aggregate {key} differs from sum of machine records.')
        self.check(math.isclose(100 * metrics['scrapKg'] / (metrics['productionKg'] + metrics['scrapKg']), metrics['scrapPct'], abs_tol=.000001), 'metric-consistency', file.name, 'Scrap denominator does not match the stated methodology.')
        self.check(math.isclose(sum(m['oeePct'] for m in monthly) / len(monthly), metrics['oeePct'], abs_tol=.000001), 'metric-consistency', file.name, 'Original monthly OEE mean differs from published summary.')
        self.check(math.isclose(monthly[-1]['oeePct'], metrics['lastMonthOeePct'], abs_tol=.000001), 'metric-consistency', file.name, 'Latest month differs from its highlighted metric.')
        self.check(math.isclose(100 * inv['stockWithTargetKg'] / inv['targetKg'], inv['coveragePct'], abs_tol=.000001), 'metric-consistency', file.name, 'Inventory coverage does not match targeted stock / target kg.')
        for machine in machines:
            computed = 100 * machine['scrapKg'] / (machine['productionKg'] + machine['scrapKg'])
            self.check(abs(computed - machine['scrapPct']) <= .00051, 'metric-consistency', file.name, f'Scrap mismatch for {machine["code"]}.')
        for value in [m['oeePct'] for m in monthly] + [m['targetPct'] for m in monthly]:
            self.check(math.isfinite(value) and 0 <= value <= 100, 'metric-domain', file.name, 'OEE/reference is outside the percentage domain.')
        self.check(not re.search(r'kilogramos reales|real data|datos reales', json.dumps(data['provenance'], ensure_ascii=False), re.I), 'synthetic-wording', file.name, 'Provenance wording can be confused with actual company data.', severity='warning')

    def standalone(self, file):
        self.check(file.is_file(), 'standalone', file, 'Standalone file does not exist.')
        if not file.is_file():
            return
        doc = Document(file.read_text(encoding='utf-8'))
        archive_node = doc.ids.get('essmor-archive')
        self.check(archive_node is not None, 'bundle-manifest', file.name, 'Embedded archive is missing.')
        if archive_node is None:
            return
        for index, script in enumerate(doc.all('script')):
            if script.attrs.get('type', '') not in JSON_TYPES and 'src' not in script.attrs:
                self.syntax(script.text(), f'{file.name}:script-{index}', script.attrs.get('type') == 'module')
        archive_text = archive_node.text()
        archive = json.loads(archive_text)
        pages, assets = archive['pages'], archive['files']
        expected_routes = {self.route(path) for path in self.docs if path.is_relative_to(self.site_root) and path.name != '404.html' and not path.relative_to(self.site_root).as_posix().startswith('demos/')}
        self.check(set(pages) == expected_routes, 'bundle-routes', file.name, f'Archived routes differ from the built site: {sorted(set(pages) ^ expected_routes)}.')
        expected_demos = {p['demo'] for entry in self.catalog for p in entry['projects']}
        archived_demos = {name for name, entry in assets.items() if name.startswith('/demos/') and entry['mime'].startswith('text/html')}
        self.check(archived_demos == expected_demos, 'bundle-demos', file.name, f'Archived demos differ from the source catalog: {sorted(archived_demos ^ expected_demos)}.')
        vm_pages = {}
        for route, page in pages.items():
            page_doc = Document(page['body'])
            vm_pages[route] = [{'tag': n.tag, 'attrs': n.attrs, 'text': n.text()} for n in page_doc.nodes]
            built_path = self.site_root / route.lstrip('/') / 'index.html'
            self.check(built_path.is_file(), 'bundle-routes', route, 'Archived page is absent from the built site.')
            if built_path.is_file():
                built = self.document(built_path)
                self.check(page['lang'] == built.all('html')[0].attrs.get('lang') and len(page_doc.all('h1')) == 1 and page_doc.all('h1')[0].text() == built.all('h1')[0].text(), 'bundle-routes', route, 'Archived language or main heading differs from the built page.')
            config = page_doc.ids.get('essmor-config')
            self.check(config is not None and json.loads(config.text()).get('lang') == page['lang'], 'bundle-configuration', route, 'Archived page has no matching language configuration.')
            self.ai_implementation(page_doc, page['lang'], Path(route.lstrip('/')) / 'index.html')
            for node in page_doc.nodes:
                asset = node.attrs.get('data-bundle-asset')
                if asset:
                    self.check(asset in assets, 'bundle-assets', route, f'Missing hydratable asset {asset}.')
                if node.tag == 'a' and node.attrs.get('href', '').startswith('/'):
                    target = node.attrs['href'].split('#')[0].split('?')[0]
                    self.check(target in pages or target in assets, 'bundle-links', route, f'Internal destination {target} is missing from the archive.')
                if node.tag in ('img', 'script', 'iframe') and node.attrs.get('src', '').startswith('/'):
                    self.check(False, 'bundle-assets', route, f'Unhydrated absolute resource: {node.attrs["src"]}.')
        xlsx_names = []
        for name, entry in assets.items():
            content = base64.b64decode(entry['data'], validate=True)
            self.check(len(content) == entry['bytes'], 'bundle-asset-integrity', name, 'Decoded asset length differs from the archive record.')
            original = self.site_root / name.lstrip('/')
            self.check(original.is_file() and hashlib.sha256(content).digest() == hashlib.sha256(original.read_bytes()).digest(), 'bundle-asset-integrity', name, 'Embedded asset differs from the built-site asset.')
            source = ROOT / 'public' / name.lstrip('/')
            if source.is_file() and original.is_file():
                self.check(source.read_bytes() == original.read_bytes(), 'build-currency', name, 'Built demo/resource differs from public source; rebuild and repackage.')
            if name.endswith('.xlsx'):
                xlsx_names.append(name)
                self.check(entry['mime'] == 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'bundle-download', name, 'Spreadsheet has incorrect MIME type.')
                try:
                    with zipfile.ZipFile(io.BytesIO(content)) as workbook:
                        self.check({'[Content_Types].xml', 'xl/workbook.xml'}.issubset(workbook.namelist()) and workbook.testzip() is None, 'bundle-download', name, 'XLSX container is incomplete or corrupt.')
                except zipfile.BadZipFile:
                    self.check(False, 'bundle-download', name, 'Embedded XLSX is not a valid ZIP container.')
        expected_xlsx = {'/' + p.relative_to(self.site_root).as_posix() for p in (self.site_root / 'demos/datos').glob('*.xlsx')}
        self.check(set(xlsx_names) == expected_xlsx and len(xlsx_names) == 4, 'bundle-download', file.name, 'Standalone edition does not include the four source workbooks.')
        runtimes = [s.text() for s in doc.all('script') if re.search(r'window\.ESSMOR_BUNDLE\s*=\s*api', s.text())]
        self.check(len(runtimes) == 1, 'bundle-runtime', file.name, 'Expected one emitted bundle runtime.')
        if len(runtimes) == 1 and self.node:
            payload = json.dumps({'archive': archive_text, 'runtime': runtimes[0], 'pages': vm_pages}, ensure_ascii=False)
            result = subprocess.run([self.node, str(ROOT / 'tools/validate_site.mjs')], input=payload, text=True, capture_output=True, timeout=30)
            self.check(result.returncode == 0, 'bundle-runtime', file.name, result.stderr.strip()[:1500])
            if result.returncode == 0:
                runtime_report = json.loads(result.stdout)
                self.checks['bundle-vm-contracts'] += runtime_report['checks']
                self.findings.extend({'file': file.name, **finding} for finding in runtime_report['findings'])
        self.bundle_summary = {'routes':len(pages), 'assets':len(assets), 'xlsx':len(xlsx_names), 'bytes':file.stat().st_size}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site-root', type=Path, default=ROOT / 'dist')
    parser.add_argument('--standalone', '--bundle', dest='standalone', type=Path, help='Check the final standalone archive and its emitted runtime in an isolated VM.')
    parser.add_argument('--json', action='store_true', help='Print the machine-readable report instead of the summary.')
    args = parser.parse_args()
    audit = Audit(args.site_root)
    audit.project_catalog()
    pages = sorted(p for p in audit.site_root.rglob('*.html') if not p.relative_to(audit.site_root).as_posix().startswith('demos/'))
    expected_routes = {'/404.html', '/privacidad/', '/en/privacy/'} | {entry['home'] for entry in audit.catalog} | {p['route'] for entry in audit.catalog for p in entry['projects']}
    actual_routes = {audit.route(page) for page in pages}
    audit.check(bool(audit.catalog) and actual_routes == expected_routes, 'site-completeness', audit.site_root, f'Emitted routes differ from the source catalog: {sorted(actual_routes ^ expected_routes)}. Run the build first.')
    for src, dest in [('src/assets/site.css', 'assets/site.css'), ('src/assets/site.js', 'assets/site.js'), ('public/data/showcase.json', 'data/showcase.json')]:
        source, target = ROOT / src, audit.site_root / dest
        if source.is_file() and target.is_file():
            audit.check(source.read_bytes() == target.read_bytes(), 'build-currency', dest, 'Built artifact differs from its source; rebuild before packaging.')
    for page in pages:
        audit.page(page)
    audit.dataset()
    if args.standalone:
        audit.standalone(args.standalone.resolve())
    errors = sum(f['severity'] == 'error' for f in audit.findings)
    report = {'scope': 'Static HTML, local resources, JavaScript parsing and source-data coherence; emitted bundle runtime contracts in a DOM stand-in when provided. No browser/visual verification.', 'pages': len(pages), 'bundle': getattr(audit, 'bundle_summary', None), 'checks': dict(audit.checks), 'externalOrigins': sorted(audit.origins), 'errors': errors, 'warnings': len(audit.findings) - errors, 'findings': audit.findings}
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print(f'ESSMOR static audit: {len(pages)} pages; {sum(audit.checks.values())} checks; {errors} errors; {report["warnings"]} warnings.')
        if report['bundle']:
            print('Standalone:', json.dumps(report['bundle']))
        for finding in audit.findings:
            print(f'{finding["severity"].upper()} [{finding["check"]}] {finding["file"]}: {finding["detail"]}')
        print(report['scope'])
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
