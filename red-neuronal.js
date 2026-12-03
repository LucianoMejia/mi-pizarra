/* =====================================================================
   Mi Pizarra — ESPACIO PARA LA RED NEURONAL
   ---------------------------------------------------------------------
   Este es el único archivo que hay que cambiar para conectar la red.
   La guía completa está en RED-NEURONAL.md.

   Contrato (no cambies estos nombres; el chat los usa):

     window.RedNeuronal = {
       nombre:  'Texto corto que se ve en el chat',
       estado:  'demo' | 'sin-conectar' | 'cargando' | 'lista' | 'error',
       async cargar() { ... },                       // 1.ª vez que se abre el chat
       async responder(mensaje, contexto) {          // cada mensaje del usuario
         return { texto: 'respuesta', acciones: [ ... ] };
       }
     };

   Las acciones son objetos JSON que Mi Pizarra dibuja por ti, por ejemplo:
     { tipo: 'grafica', funciones: ['f(x) = x^2 - 3', 'g(x) = 2x'] }
   La lista completa está en RED-NEURONAL.md y en MiPizarra.acciones.

   Lo de abajo es un MODO DEMOSTRACIÓN con reglas sencillas (no es una red):
   sirve para probar el chat y las acciones mientras la red no esté lista.
   Reemplaza el cuerpo de cargar() y responder() por tu modelo.
   ===================================================================== */
(() => {
  'use strict';

  // ---------- Reglas de demostración (bórralas al conectar la red) ----------
  const quitarTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const entreComillas = (s) => { const m = s.match(/["“«']([^"”»']+)["”»']/); return m ? m[1].trim() : null; };

  function separarFunciones(resto) {
    // "x^2 y 2x+1" / "x^2, 2x+1" / "y = x^2; y = 2x"  →  ['x^2', '2x+1']
    return resto
      .split(/\s*[;,]\s*|\s+y\s+(?!=)|\s+e\s+(?!=)/i)
      .map((s) => s.trim().replace(/[.¿?¡!]+$/, ''))
      .filter(Boolean);
  }

  function demo(mensaje) {
    const t = quitarTildes(mensaje.trim().toLowerCase());

    if (/\b(plano|ejes)\b/.test(t) && !/[x0-9]/.test(t)) {
      return { texto: 'Listo, aquí tienes un plano cartesiano. Doble clic encima para agregarle funciones.', acciones: [{ tipo: 'grafica', funciones: [] }] };
    }

    // Figuras primero: «dibuja un círculo» no es una función.
    const formas = [[/circulo|circunferencia|elipse|ovalo/, 'ellipse'], [/cuadrado/, 'rect', 4, 4], [/rectangulo/, 'rect'], [/triangulo/, 'triangle'], [/flecha/, 'arrow'], [/linea|recta|segmento/, 'line']];
    for (const [re, forma, ancho, alto] of formas) {
      if (re.test(t) && !/[x0-9]\s*[\^*+\-/=]|\bx\b/.test(t)) return { texto: 'Listo, ya está la figura.', acciones: [{ tipo: 'figura', forma, ancho: ancho || (forma === 'ellipse' ? 4 : 6), alto: alto || 4 }] };
    }

    let m = mensaje.match(/(?:gr[aá]fica(?:me)?|dibuja(?:me)?|traza|plotea|grafique)\s+(?:la\s+funci[oó]n\s+|las\s+funciones\s+)?(.+)/i);
    if (m) {
      const fns = separarFunciones(m[1]);
      if (fns.length) {
        const otra = /\b(agrega|anade|añade|tambien|además|ademas)\b/i.test(mensaje);
        return otra
          ? { texto: 'Agregué la función a la última gráfica.', acciones: fns.map((f) => ({ tipo: 'agregar_funcion', funcion: f })) }
          : { texto: fns.length > 1 ? `Grafiqué ${fns.length} funciones.` : 'Aquí está la gráfica.', acciones: [{ tipo: 'grafica', funciones: fns }] };
      }
    }

    m = mensaje.match(/(?:agrega|añade|anade)\s+(?:la\s+funci[oó]n\s+)?(.+?)(?:\s+a\s+la\s+gr[aá]fica)?$/i);
    if (m && /x/.test(m[1])) return { texto: 'Agregué la función a la última gráfica.', acciones: separarFunciones(m[1]).map((f) => ({ tipo: 'agregar_funcion', funcion: f })) };

    m = mensaje.match(/f[oó]rmula\s*:?\s*(.+)/i);
    if (m) return { texto: 'Escribí la fórmula.', acciones: [{ tipo: 'formula', latex: entreComillas(m[1]) || m[1].trim() }] };

    m = mensaje.match(/(?:escribe|anota|pon(?:\s+el\s+texto)?)\s*:?\s*(.+)/i);
    if (m) return { texto: 'Escribí el texto en la pizarra.', acciones: [{ tipo: 'texto', texto: entreComillas(m[1]) || m[1].trim() }] };

    return {
      texto: 'Todavía estoy en modo demostración: la red neuronal no está conectada. Por ahora entiendo cosas como «grafica x^2 - 3», «un plano cartesiano», «escribe "Teorema de Pitágoras"», «fórmula a^2 + b^2 = c^2» o «dibuja un círculo».',
      acciones: []
    };
  }

  // ---------- Contrato que usa el chat ----------
  window.RedNeuronal = {
    nombre: 'Modo demostración',
    estado: 'demo',

    // Aquí se carga el modelo (pesos, vocabulario, worker…). Se llama una sola vez.
    async cargar() {
      // Ejemplo con TensorFlow.js:
      //   this.estado = 'cargando';
      //   this.modelo = await tf.loadLayersModel('modelo/model.json');
      //   this.estado = 'lista'; this.nombre = 'Red neuronal';
    },

    // Recibe el mensaje y el contexto de la pizarra; devuelve texto + acciones.
    async responder(mensaje, contexto) {
      return demo(mensaje, contexto);
    }
  };
})();
