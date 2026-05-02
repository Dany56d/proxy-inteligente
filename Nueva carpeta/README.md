# 🤖 Proxy Inteligente — Generador de Pruebas Unitarias

Un servidor backend que actúa como proxy entre el cliente y un LLM (Claude / Ollama), transformando funciones de código en pruebas unitarias estructuradas.

## Arquitectura

```
Cliente (JSON) → [Validación Entrada] → [Proxy / LLM] → [Validación Salida] → Cliente (Test Code)
```

### Paradigma DOP (Data-Oriented Programming)
Todas las estructuras de comunicación interna son **inmutables** (`Object.freeze`):
- `createRequest(raw)` — estructura de petición validada
- `createResponse(status, test, error)` — estructura de respuesta uniforme
- `createLogEntry(lenguaje, latencia, status)` — estructura de log

---

## Instalación y Uso

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar servidor
npm start

# Opcional: modo desarrollo con auto-reload
npm run dev
```

El servidor escucha en **http://localhost:3000**

---

## API Reference

### `POST /generate-test`

**Request Body:**
```json
{
  "lenguaje": "Python",
  "codigo": "def suma(a, b):\n    return a + b"
}
```

**Response 200 — Éxito:**
```json
{
  "status": "success",
  "test": "import pytest\n\ndef test_suma_numeros_positivos():\n    assert suma(2, 3) == 5\n..."
}
```

**Response 400 — Validación fallida:**
```json
{
  "status": "error",
  "error": "El campo \"codigo\" es requerido y no puede estar vacío."
}
```

**Response 500 — Modelo no disponible:**
```json
{
  "status": "error",
  "error": "El motor de inferencia no está disponible o tardó demasiado en responder."
}
```

### `GET /health`
```json
{
  "status": "ok",
  "model": "claude-sonnet-4-20250514",
  "temperature": 0.1,
  "timestamp": "2025-05-02T10:30:00.000Z"
}
```

---

## System Prompt — Arquitectura

El system prompt inyectado al modelo tiene estas reglas:

1. **Identificación de librería** — mapeo explícito por lenguaje:
   - Python → `pytest` / `unittest`
   - Java → `JUnit 5`
   - JavaScript → `Jest`
   - Go → `testing` package
   - C# → `xUnit` / `NUnit`
   - etc.

2. **Salida pura** — solo código, sin markdown, sin explicaciones

3. **Cobertura mínima** — happy path + edge case + caso de falla

4. **Temperatura `0.1`** — respuestas técnicas y deterministas

---

## Logs de Consola

```
[2025-05-02T10:30:01.123Z] | Lenguaje: Python         | Latencia:   1823ms | ✅ Éxito
[2025-05-02T10:30:45.456Z] | Lenguaje: Java           | Latencia:   2104ms | ✅ Éxito
[2025-05-02T10:31:20.789Z] | Lenguaje: N/A            | Latencia:      3ms | ❌ Fallo
```

---

## Pruebas con curl

```bash
# Python
curl -X POST http://localhost:3000/generate-test \
  -H "Content-Type: application/json" \
  -d '{"lenguaje":"Python","codigo":"def multiplicar(a, b):\n    return a * b"}'

# Java
curl -X POST http://localhost:3000/generate-test \
  -H "Content-Type: application/json" \
  -d '{"lenguaje":"Java","codigo":"public int factorial(int n) { return n <= 1 ? 1 : n * factorial(n-1); }"}'

# JavaScript
curl -X POST http://localhost:3000/generate-test \
  -H "Content-Type: application/json" \
  -d '{"lenguaje":"JavaScript","codigo":"function isPalindrome(s) { return s === s.split(\"\").reverse().join(\"\"); }"}'

# Error: campos vacíos
curl -X POST http://localhost:3000/generate-test \
  -H "Content-Type: application/json" \
  -d '{"lenguaje":"","codigo":""}'
```

---

## Configuración de Variables de Entorno

| Variable | Default | Descripción |
|----------|---------|-------------|
| `PORT` | `3000` | Puerto del servidor |
| `OLLAMA_URL` | `http://localhost:11434/api/generate` | URL de Ollama (si se usa) |
| `MODEL` | `claude-sonnet-4-20250514` | Modelo a usar |

---

## Tecnologías

- **Runtime**: Node.js ≥ 18 (fetch nativo incluido)
- **Framework**: Express.js
- **LLM**: Claude Sonnet (Anthropic API) o Ollama local
- **Paradigma**: DOP con `Object.freeze()`
- **Temperatura**: `0.1` — determinista y técnico
