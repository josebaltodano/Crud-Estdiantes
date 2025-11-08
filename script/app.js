// ===================== CONFIG =====================
// Si usas Strapi local, deja esta. Si usas tu Render, cambia aquí.
const API_BASE = "http://localhost:1337/api/estudiantes";

// ===================== UTIL =====================
function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// Normaliza item para 2 formas de respuesta:
// 1) Strapi v4 tradicional: { id, attributes:{Nombre, ...}, documentId? }
// 2) "plano" como tu screenshot: { id, documentId, Nombre, Apellido, Edad, ... }
function normalizeItem(item) {
  const docId = item.documentId ?? item.id;
  const attrs = item.attributes ?? item;
  return {
    documentId: docId,
    id: item.id,
    Nombre: attrs.Nombre ?? attrs.nombre ?? "",
    Apellido: attrs.Apellido ?? attrs.apellido ?? "",
    Edad: attrs.Edad ?? attrs.edad ?? "",
  };
}

// Manejo de respuestas, incluyendo 204 No Content (DELETE en Strapi puede devolverlo)
async function handleResponse(resp) {
  if (!resp.ok) {
    let detail = "";
    try { detail = JSON.stringify(await resp.json()); } catch {}
    throw new Error(`HTTP ${resp.status} ${resp.statusText} ${detail ? "→ " + detail : ""}`);
  }

  // 204 o sin cuerpo
  const contentLength = resp.headers.get("content-length");
  const contentType = resp.headers.get("content-type") || "";
  if (resp.status === 204 || contentLength === "0") return null;

  // Si es JSON, parsea; si no, devuelve texto
  if (contentType.includes("application/json")) return resp.json();
  return resp.text();
}

// ===================== APP =====================
document.addEventListener("DOMContentLoaded", () => {
  // ----- Selectores (existen porque estamos dentro de DOMContentLoaded)
  const form = document.getElementById("formEstudiante");
  const idInput = document.getElementById("id");
  const nombreInput = document.getElementById("nombre");
  const apellidoInput = document.getElementById("apellido");
  const edadInput = document.getElementById("edad");

  const estado = document.getElementById("estado");
  const tbody = document.getElementById("tbodyEstudiantes");
  const btnLimpiar = document.getElementById("btnLimpiar");
  const tabla = document.getElementById("tablaEstudiantes");

  function setEstado(texto, tipo = "") {
    estado.textContent = texto;
    estado.classList.remove("cargando", "error", "ok");
    if (tipo) estado.classList.add(tipo);
  }

  function limpiarFormulario() {
    idInput.value = "";
    form.reset();
    nombreInput.focus();
  }

  function leerFormulario() {
    return {
      Nombre: nombreInput.value.trim(),
      Apellido: apellidoInput.value.trim(),
      Edad: Number(edadInput.value || 0),
    };
  }

  function llenarFormulario(item) {
    idInput.value = item.documentId || "";
    nombreInput.value = item.Nombre ?? "";
    apellidoInput.value = item.Apellido ?? "";
    edadInput.value = item.Edad ?? "";
    nombreInput.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ----- CRUD -----
  async function obtenerEstudiantes() {
    setEstado("Cargando estudiantes...", "cargando");
    const resp = await fetch(API_BASE);
    const json = await handleResponse(resp);
    const data = Array.isArray(json?.data) ? json.data : [];
    const normalizados = data.map(normalizeItem);
    setEstado("Estudiantes cargados", "ok");
    return normalizados;
  }

  function renderTabla(lista) {
    tbody.innerHTML = "";
    if (!lista.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">Sin datos</td></tr>`;
      return;
    }
    lista.forEach((it, i) => {
      const tr = document.createElement("tr");
      tr.dataset.documentId = it.documentId ?? it.id;
      tr.innerHTML = `
        <td>${i + 1}</td>
        <td>${escapeHtml(it.Nombre)}</td>
        <td>${escapeHtml(it.Apellido)}</td>
        <td>${escapeHtml(it.Edad)}</td>
        <td>
          <div class="btn-group btn-group-sm" role="group">
            <button type="button" class="btn btn-outline-primary btn-editar">Editar</button>
            <button type="button" class="btn btn-outline-danger btn-eliminar">Eliminar</button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  async function crear(estudiante) {
    setEstado("Guardando...", "cargando");
    const resp = await fetch(API_BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: estudiante }),
    });
    await handleResponse(resp);
    setEstado("Creado correctamente", "ok");
  }

  async function actualizar(documentId, estudiante) {
    if (!documentId) throw new Error("Falta documentId para actualizar");
    setEstado("Actualizando...", "cargando");
    const resp = await fetch(`${API_BASE}/${encodeURIComponent(documentId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: estudiante }),
    });
    await handleResponse(resp);
    setEstado("Actualizado correctamente", "ok");
  }

  async function eliminar(documentId) {
    if (!documentId) throw new Error("Falta documentId para eliminar");
    setEstado("Eliminando...", "cargando");
    const resp = await fetch(`${API_BASE}/${encodeURIComponent(documentId)}`, {
      method: "DELETE",
    });
    await handleResponse(resp); // Maneja 204 sin intentar JSON
    setEstado("Eliminado correctamente", "ok");
  }

  // ----- Eventos -----
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const docId = idInput.value.trim();
      const payload = leerFormulario();

      if (docId) await actualizar(docId, payload);
      else await crear(payload);

      limpiarFormulario();
      const lista = await obtenerEstudiantes();
      renderTabla(lista);
    } catch (err) {
      console.error(err);
      setEstado(`Error: ${err.message}`, "error");
    }
  });

  btnLimpiar.addEventListener("click", () => {
    limpiarFormulario();
  });

  tabla.addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;

    const tr = e.target.closest("tr");
    if (!tr) return;
    const docId = tr.dataset.documentId;

    if (btn.classList.contains("btn-editar")) {
      const tds = tr.querySelectorAll("td");
      const fila = {
        documentId: docId,
        Nombre: tds[1]?.textContent?.trim() ?? "",
        Apellido: tds[2]?.textContent?.trim() ?? "",
        Edad: tds[3]?.textContent?.trim() ?? "",
      };
      llenarFormulario(fila);
    }

    if (btn.classList.contains("btn-eliminar")) {
      if (!confirm("¿Seguro que deseas eliminar este estudiante?")) return;
      try {
        await eliminar(docId);
        const lista = await obtenerEstudiantes();
        renderTabla(lista);
      } catch (err) {
        console.error(err);
        setEstado(`Error: ${err.message}`, "error");
      }
    }
  });

  // ----- Inicio -----
  (async () => {
    try {
      const lista = await obtenerEstudiantes();
      renderTabla(lista);
    } catch (err) {
      console.error(err);
      setEstado(`Error: ${err.message}`, "error");
    }
  })();
});
