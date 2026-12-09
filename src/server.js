import http from "node:http";
import os from "node:os";
import { addition, multiplication } from "./calc.js";

// En production, le fichier .env est fourni par un secret Docker Swarm (/app/.env)
try {
  process.loadEnvFile(".env");
  console.log("Fichier .env chargé");
} catch {
  console.log("Pas de fichier .env, on utilise les variables d'environnement");
}

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    // VERSION VOLONTAIREMENT CASSEE pour tester le rollback automatique
    res.statusCode = 500;
    res.end("ko");
    return;
  }

  res.setHeader("Content-Type", "application/json");
  res.end(
    JSON.stringify({
      app: process.env.APP_NAME || "calc",
      version: process.env.APP_VERSION || "dev",
      // permet de voir quel replica a répondu
      hostname: os.hostname(),
      addition: addition(2, 3),
      multiplication: multiplication(4, 5),
    })
  );
});

server.listen(PORT, () => {
  console.log(`Serveur démarré sur le port ${PORT}`);
});
