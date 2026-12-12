/* Python computation runs off the UI thread. The pipeline modules are unchanged. */
self.onmessage = async event => {
  const task = event.data;
  const progress = (message, percent) => self.postMessage({type:'progress', message, percent});
  try {
    progress('Cargando el motor de cálculo', 5);
    importScripts(task.engine + 'pyodide.js');
    const py = await loadPyodide({indexURL:task.engine});
    progress('Preparando pandas y NumPy', 19);
    await py.loadPackage(['numpy', 'pandas']);
    const fs = py.FS;
    fs.mkdir('/w');
    progress('Leyendo tus archivos', 34);
    for (const file of task.files) fs.writeFile('/w/' + file.name, new Uint8Array(file.buffer));
    if (task.previousProgram) fs.writeFile('/w/programa_prev.json', task.previousProgram);
    for (const [name, encoded] of Object.entries(task.wheels)) {
      const binary = atob(encoded);
      const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
      fs.writeFile('/w/' + name, bytes);
    }
    await py.runPythonAsync(`import zipfile,glob,sys
for w in glob.glob('/w/*.whl'): zipfile.ZipFile(w).extractall('/w/lib')
sys.path.insert(0,'/w/lib')`);
    for (const [name, code] of Object.entries(task.scripts)) fs.writeFile('/w/' + name, code);
    const P = name => '__' + name + '__';
    fs.writeFile('/w/tpl.txt', '{"D":'+P('DATA')+',"META":'+P('META')+',"TXT":'+P('TXT')+',"PL":'+P('PLANTA')+',"OTXT":'+P('OTXT')+',"BIT":'+P('BIT')+',"KAN":'+P('KAN')+',"PRG":'+P('PRG')+',"KG":'+P('KGML')+'}');
    fs.writeFile('/w/arguments.json', JSON.stringify(task.arguments));
    progress('Calculando merma, OEE, detenciones y cobertura', 48);
    await py.runPythonAsync(`import sys,io,contextlib,json
sys.path.insert(0,'/w')
sys.argv=json.load(open('/w/arguments.json'))
_log=io.StringIO()
with contextlib.redirect_stdout(_log):
    exec(compile(open('/w/build_report.py').read(),'/w/build_report.py','exec'),{'__name__':'__main__','__file__':'/w/build_report.py'})`);
    progress('Verificando los resultados', 94);
    const result = JSON.parse(new TextDecoder().decode(fs.readFile('/w/out.txt')));
    if (!result.D || !result.META) throw new Error('El resultado no contiene los indicadores requeridos.');
    self.postMessage({type:'complete', result});
  } catch (error) {
    self.postMessage({type:'error', message:String(error.message || error)});
  }
};
