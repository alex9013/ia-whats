const { google } = require('googleapis');
const path = require('path');
const fs = require('fs');

// Rutas a tus archivos de OAuth
const CREDENTIALS_PATH = path.join(__dirname, '..', 'credentials', 'client_secret.json');
const TOKEN_PATH = path.join(__dirname, '..', 'credentials', 'tokens.json');

// Función para obtener el cliente autenticado
function getAuthClient() {
  if (!fs.existsSync(CREDENTIALS_PATH)) {
    throw new Error('❌ No se encontró client_secret.json en credentials/');
  }
  if (!fs.existsSync(TOKEN_PATH)) {
    throw new Error('❌ No se encontró tokens.json. Ejecuta: node drive-auth.js');
  }

  const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
  const token = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8'));
  
  const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;
  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
  
  oAuth2Client.setCredentials(token);
  
  // Auto-refresh de tokens
  oAuth2Client.on('tokens', (tokens) => {
    if (tokens.refresh_token) {
      token.refresh_token = tokens.refresh_token;
    }
    Object.assign(token, tokens);
    try {
      fs.writeFileSync(TOKEN_PATH, JSON.stringify(token, null, 2));
      console.log('🔄 Tokens actualizados automáticamente');
    } catch (err) {
      console.error('⚠️ Error al guardar tokens:', err.message);
    }
  });
  
  return oAuth2Client;
}

const driveService = google.drive({
  version: 'v3',
  auth: getAuthClient()
});

// 🔹 Crear carpeta si no existe
async function crearCarpeta(nombre, parentId = null) {
  try {
    const query = `name='${nombre}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;

    const res = await driveService.files.list({
      q: parentId ? `${query} and '${parentId}' in parents` : query,
      fields: 'files(id, name)',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true
    });

    if (res.data.files.length > 0) {
      console.log(`✅ Carpeta "${nombre}" ya existe: ${res.data.files[0].id}`);
      return res.data.files[0].id;
    }

    const fileMetadata = {
      name: nombre,
      mimeType: 'application/vnd.google-apps.folder',
      parents: parentId ? [parentId] : []
    };

    const folder = await driveService.files.create({
      resource: fileMetadata,
      fields: 'id',
      supportsAllDrives: true
    });

    console.log(`✅ Carpeta "${nombre}" creada: ${folder.data.id}`);
    return folder.data.id;
  } catch (error) {
    console.error(`❌ Error al crear carpeta "${nombre}":`, error.message);
    throw error;
  }
}

// 🔹 Subir archivo
async function subirArchivo(nombreArchivo, rutaArchivo, parentId) {
  try {
    const fileMetadata = {
      name: nombreArchivo,
      parents: [parentId]
    };

    const media = {
      mimeType: 'image/jpeg',
      body: fs.createReadStream(rutaArchivo)
    };

    const file = await driveService.files.create({
      resource: fileMetadata,
      media,
      fields: 'id, webViewLink',
      supportsAllDrives: true
    });

    console.log(`✅ Archivo "${nombreArchivo}" subido: ${file.data.id}`);
    return file.data.id;
  } catch (error) {
    console.error(`❌ Error al subir archivo "${nombreArchivo}":`, error.message);
    throw error;
  }
}

module.exports = {
  crearCarpeta,
  subirArchivo
};