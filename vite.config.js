import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { Buffer } from 'node:buffer'
import { processUfdrUpload, MAX_UPLOAD_BYTES } from './server/ufdrBackendService.js'

function ufdrBackendPlugin() {
  return {
    name: 'ufdr-backend-plugin',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url === '/api/status' && req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ status: 'online', parser: 'ForensicAI UFDR Extraction Engine v2.5.0' }));
          return;
        }

        if (req.url === '/api/upload-ufdr' && req.method === 'POST') {
          try {
            const chunks = [];
            let totalLength = 0;

            req.on('data', (chunk) => {
              totalLength += chunk.length;
              if (totalLength > MAX_UPLOAD_BYTES) {
                res.statusCode = 413;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ success: false, error: 'Uploaded file exceeds 500MB size limit.' }));
                req.destroy();
                return;
              }
              chunks.push(chunk);
            });

            req.on('end', async () => {
              const fullBuffer = Buffer.concat(chunks);
              const contentType = req.headers['content-type'] || '';
              let fileBuffer = fullBuffer;
              let fileName = 'extraction.ufdr';

              // If multipart/form-data, extract the binary body from boundaries
              if (contentType.includes('multipart/form-data')) {
                const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
                if (boundaryMatch) {
                  const boundary = boundaryMatch[1] || boundaryMatch[2];
                  
                  // Locate filename
                  const headerStr = fullBuffer.slice(0, 2048).toString('binary');
                  const filenameMatch = headerStr.match(/filename="([^"]+)"/i);
                  if (filenameMatch) {
                    fileName = filenameMatch[1];
                  }

                  // Find header separator \r\n\r\n
                  const headerEndIndex = fullBuffer.indexOf(Buffer.from('\r\n\r\n'));
                  if (headerEndIndex !== -1) {
                    const bodyStart = headerEndIndex + 4;
                    // Find closing boundary
                    const bodyEnd = fullBuffer.indexOf(Buffer.from(`\r\n--${boundary}`), bodyStart);
                    if (bodyEnd !== -1) {
                      fileBuffer = fullBuffer.slice(bodyStart, bodyEnd);
                    } else {
                      fileBuffer = fullBuffer.slice(bodyStart);
                    }
                  }
                }
              }

              const result = await processUfdrUpload(fileBuffer, fileName);
              res.statusCode = result.success ? 200 : 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            });
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: err.message }));
          }
          return;
        }

        next();
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ufdrBackendPlugin()],
})
