const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const http = require('http');
const url = require('url');
const { exec } = require('child_process');

const CREDENTIALS_PATH = path.join(__dirname, 'credentials', 'client_secret.json');
const TOKEN_PATH = path.join(__dirname, 'credentials', 'tokens.json');

// Cargar credenciales
if (!fs.existsSync(CREDENTIALS_PATH)) {
  console.error('❌ No se encontró client_secret.json en credentials/');
  process.exit(1);
}

const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
const { client_secret, client_id, redirect_uris } = credentials.installed || credentials.web;

// Crear cliente OAuth2
const oAuth2Client = new google.auth.OAuth2(
  client_id,
  client_secret,
  redirect_uris[0]
);

// Scopes necesarios
const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file'
];

console.log('🔐 Iniciando proceso de autenticación...');
console.log(`📍 Redirect URI: ${redirect_uris[0]}`);

// Generar URL de autorización
const authUrl = oAuth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: SCOPES,
  prompt: 'consent' // Fuerza a pedir permisos de nuevo
});

console.log('\n🌐 Abriendo navegador para autorización...');
console.log('Si no se abre automáticamente, abre esta URL:');
console.log(authUrl);
console.log('');

// Crear servidor HTTP temporal para recibir el código
const server = http.createServer(async (req, res) => {
  try {
    if (req.url.indexOf('/oauth2callback') > -1) {
      const qs = new url.URL(req.url, 'http://localhost:3000').searchParams;
      const code = qs.get('code');
      
      console.log('✅ Código de autorización recibido');
      
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <title>Autorización exitosa</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              height: 100vh;
              margin: 0;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            }
            .container {
              background: white;
              padding: 40px;
              border-radius: 10px;
              box-shadow: 0 10px 40px rgba(0,0,0,0.3);
              text-align: center;
              max-width: 500px;
            }
            h1 { color: #667eea; margin-bottom: 20px; }
            p { color: #666; font-size: 18px; line-height: 1.6; }
            .success { color: #10b981; font-size: 60px; margin-bottom: 20px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="success">✅</div>
            <h1>¡Autorización exitosa!</h1>
            <p>Tu bot de WhatsApp ya tiene acceso a Google Drive.</p>
            <p>Puedes cerrar esta ventana y volver a tu terminal.</p>
          </div>
        </body>
        </html>
      `);
      
      // Intercambiar código por tokens
      const { tokens } = await oAuth2Client.getToken(code);
      oAuth2Client.setCredentials(tokens);
      
      // Guardar tokens
      fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2));
      console.log('💾 Tokens guardados en:', TOKEN_PATH);
      console.log('✅ ¡Autenticación completada exitosamente!');
      console.log('');
      console.log('🎉 Ahora puedes ejecutar tu bot con: npm start');
      
      // Cerrar servidor
      setTimeout(() => {
        server.close();
        process.exit(0);
      }, 1000);
    }
  } catch (error) {
    console.error('❌ Error al procesar autorización:', error.message);
    res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Error</title>
      </head>
      <body>
        <h1>❌ Error en la autorización</h1>
        <p>${error.message}</p>
        <p>Revisa la consola para más detalles.</p>
      </body>
      </html>
    `);
  }
});

// Iniciar servidor
server.listen(3000, () => {
  console.log('🚀 Servidor de autorización iniciado en http://localhost:3000');
  exec(`start "" "${authUrl}"`);
});

// Manejar errores del servidor
server.on('error', (error) => {
  console.error('❌ Error al iniciar servidor:', error.message);
  
  if (error.code === 'EADDRINUSE') {
    console.error('');
    console.error('⚠️  El puerto 3000 ya está en uso.');
    console.error('   Soluciones:');
    console.error('   1. Cierra cualquier aplicación usando el puerto 3000');
    console.error('   2. O espera unos segundos y vuelve a intentar');
  }
  
  process.exit(1);
});