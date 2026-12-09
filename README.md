# Intégration et déploiement continu

Petite application Node.js (`src/calc.js` + un serveur HTTP `src/server.js`) utilisée pour les exercices de CI/CD avec GitHub Actions.

## Workflows

| Fichier | Déclencheur | Rôle |
|---|---|---|
| `ci.yml` | `push` | Exo 1 : installer et lancer les tests |
| `build.yml` | manuel | Exo 2 : build + artefact `dist/` |
| `deploy.yml` | manuel (staging / production) | Exo 3 : build une fois, tests en matrice, deploy |
| `sync-secrets.yml` | manuel ou appelé par `release.yml` | Copie le secret GitHub `ENV_FILE_CONTENT` vers un secret Docker Swarm |
| `release.yml` | tag `v*` | Tests → image dans GHCR → sync des secrets → `docker stack deploy` |
| `rollback.yml` | manuel (version) | Redéploie une version déjà publiée (image + secret de cette version) |

## Docker Compose

- `compose.yml` : **développement local** (build de l'image, variables en clair)
- `compose.swarm.yml` : **déploiement Docker Swarm** (image GHCR, secret externe, 3 replicas, rolling update + rollback)

```bash
# en local
docker compose up --build
curl http://localhost:3000
```

## Préparer le serveur (une seule fois)

Sur le serveur :

```bash
docker swarm init
# l'utilisateur qui se connecte en SSH doit pouvoir lancer docker
sudo usermod -aG docker <user>
```

Créer une clé SSH réservée à GitHub Actions (sur son poste) :

```bash
ssh-keygen -t ed25519 -f github-actions -N ""
ssh-copy-id -i github-actions.pub <user>@<ip-du-serveur>
ssh-keyscan <ip-du-serveur>      # => contenu de SSH_KNOWN_HOSTS
```

## Configurer GitHub

`Settings > Environments > production` :

| Type | Nom | Valeur |
|---|---|---|
| Variable | `MASTER_HOST` | IP ou nom du manager Swarm |
| Variable | `SSH_USER` | utilisateur SSH sur le serveur |
| Variable | `API_URL` | `https://api.example.com` (exo 3) |
| Secret | `SSH_PRIVATE_KEY` | contenu du fichier `github-actions` |
| Secret | `SSH_KNOWN_HOSTS` | résultat de `ssh-keyscan` |
| Secret | `ENV_FILE_CONTENT` | contenu du `.env` de prod, ex : `APP_NAME=calc-prod` |

+ « Required reviewers » sur `production` (approbation obligatoire).

## Faire une release

```bash
git tag v1.0.0
git push origin v1.0.0
```

L'image est publiée dans `ghcr.io/ldoualito/int-gration-et-d-ploiement-continu:v1.0.0`.

## Revenir à une version précédente

**Automatique** : dans `compose.swarm.yml`, `failure_action: rollback`. Si une nouvelle version
ne devient pas « healthy » (healthcheck du Dockerfile sur `/health`) pendant la mise à jour,
Swarm revient tout seul à la version précédente (image + secret).
Comme `order: start-first`, les anciens conteneurs restent en ligne pendant ce temps.
Le workflow attend la fin de la mise à jour (`--detach=false`) puis vérifie l'image en ligne :
si Swarm a fait un rollback, le job `deploy` échoue (rouge) au lieu d'afficher un faux succès.

Testé avec le tag `v1.0.1-broken` (branche `demo-rollback`, `/health` renvoie 500) :
Swarm est revenu à `v1.0.0` en ~50 s, sans coupure.

```bash
docker service inspect my-app_app --format '{{.UpdateStatus.State}}'   # rollback_completed
docker service ps my-app_app                                            # tâche "Failed" sur la version cassée
```

**Manuel** : onglet Actions → **Rollback** → *Run workflow* → version à remettre (ex : `v1.0.0`).
Possible aussi directement sur le serveur : `docker service rollback my-app_app`.

## Vérifier le déploiement (sur le serveur)

```bash
ssh <user>@<ip-du-serveur>

docker node ls                    # les nœuds du Swarm
docker stack ls                   # la stack my-app
docker stack services my-app      # 3/3 replicas
docker stack ps my-app            # les tâches et leur état
docker service ps my-app_app      # historique (update / rollback)
docker secret ls                  # les secrets app_env_<version>
curl http://localhost:3000        # l'application répond
```
