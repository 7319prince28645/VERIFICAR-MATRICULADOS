const express = require('express');
const cors = require('cors');
const path = require('path');
const { verificarMatricula } = require('./scraper');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Ruta para servir la página principal
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Endpoint para verificar matrícula (con resultados en tiempo real)
app.post('/verificar', async (req, res) => {
  const { ids, periodo } = req.body;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: 'Debe proporcionar al menos un ID' });
  }

  if (!periodo || !/^\d{6}$/.test(periodo)) {
    return res.status(400).json({ error: 'Debe proporcionar un período válido (formato: 202610)' });
  }

  // Configurar Server-Sent Events para resultados en tiempo real
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    // Callback para enviar resultados en tiempo real
    const onProgress = (resultado) => {
      res.write(`data: ${JSON.stringify(resultado)}\n\n`);
    };

    const resultados = await verificarMatricula(ids, periodo, onProgress);
    
    // Enviar señal de finalización
    res.write(`data: ${JSON.stringify({ tipo: 'finalizado', total: resultados.length })}\n\n`);
    res.end();
  } catch (error) {
    console.error('Error al verificar matrícula:', error);
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.end();
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});

