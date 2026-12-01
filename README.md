# 11Captcha

11Captcha est un CAPTCHA open source que vous hébergez vous-même. Vous installez le serveur, vous créez vos sites et vos clés depuis un tableau de bord, puis vous ajoutez le widget à vos formulaires. Rien ne passe par un service tiers : les clés, les statistiques et les données restent sur votre machine.

Version actuelle : 1.2.0. Licence MIT.

## Ce que ça fait

- Trois types de défis : calcul, preuve de travail (le navigateur effectue un petit calcul) et invisible (preuve de travail sans aucune action de l'utilisateur). Un mode aléatoire alterne entre calcul et preuve de travail.
- Un widget léger, accessible au clavier et aux lecteurs d'écran, en six langues : français, anglais, espagnol, allemand, italien et portugais.
- Une API REST pour créer des défis, les résoudre et vérifier les jetons côté serveur.
- Un tableau de bord React pour gérer vos sites, vos clés, vos réglages, vos statistiques, vos adresses bloquées et vos sauvegardes.
- Deux paquets distincts : un pour le navigateur, un pour le serveur.

## Ce qu'il faut avant de commencer

- Docker et Docker Compose pour l'installation la plus simple.
- Ou bien Node.js 20 ou plus récent, et PostgreSQL 12 ou plus récent.

## Installation avec Docker

Copiez le fichier d'exemple et remplissez deux valeurs : un mot de passe pour la base de données et un secret d'application d'au moins 32 caractères.

```
cp .env.example .env
```

Dans `.env`, remplacez `POSTGRES_PASSWORD` et `APP_SECRET` par vos propres valeurs. Vous pouvez générer un secret avec :

```
openssl rand -hex 32
```

Puis lancez :

```
docker compose up -d --build
```

Le serveur écoute sur le port 3011. Les migrations de la base sont appliquées automatiquement au démarrage.

## Installation sans Docker

Créez une base PostgreSQL et un utilisateur, puis :

```
npm install
node bin/11captcha.js install
```

La commande `install` écrit un fichier `.env` avec un secret aléatoire et construit le tableau de bord. Ouvrez ce fichier et corrigez `DATABASE_URL` pour qu'il pointe vers votre base. Ensuite :

```
node bin/11captcha.js start
```

Pour taper simplement `11captcha` au lieu de `node bin/11captcha.js`, exécutez `npm link` à la racine du projet.

## Première connexion

Ouvrez `http://localhost:3011` dans votre navigateur. Le premier compte que vous créez devient l'administrateur. Ensuite les inscriptions se ferment : pour autoriser d'autres comptes, mettez `ALLOW_REGISTER=true` dans `.env`.

Si vous exposez le serveur sur Internet, placez-le derrière un reverse proxy HTTPS et réglez `TRUST_PROXY=1` et `COOKIE_SECURE=true` (voir la section sur la configuration).

## Ajouter un site et récupérer ses clés

1. Dans le tableau de bord, ouvrez Sites web et ajoutez un site avec un nom et son domaine, par exemple `example.com`. Les sous-domaines sont acceptés automatiquement. Pour tester, vous pouvez utiliser `*` (toutes les origines) ou cocher « Autoriser localhost » dans les réglages.
2. À la création, une fenêtre affiche la clé secrète. Elle n'est montrée qu'une seule fois, car le serveur n'en garde qu'une empreinte. Copiez-la tout de suite. Si vous la perdez, régénérez les clés depuis la page Clés API.
3. La clé publique (Site Key) reste visible à tout moment dans Clés API, avec des exemples de code prêts à copier.

## Ajouter le widget à une page

Le cas le plus simple, en HTML :

```html
<script src="https://captcha.example.com/widget.js" async></script>
<form method="post" action="/contact">
  <input name="email" type="email">
  <div class="c11-captcha" data-sitekey="11c_pk_votre_cle_publique"></div>
  <button>Envoyer</button>
</form>
```

Remplacez `captcha.example.com` par l'adresse de votre serveur 11Captcha. Quand l'utilisateur réussit, le widget ajoute un champ caché nommé `c11-token` dans le formulaire.

Attributs disponibles sur la balise du widget :

| Attribut | Rôle |
| --- | --- |
| `data-sitekey` | Clé publique du site (obligatoire) |
| `data-lang` | Code de langue, ou `auto` pour suivre le navigateur |
| `data-theme` | `light` ou `dark` |
| `data-size` | `compact` pour une version réduite |
| `data-callback` | Nom d'une fonction globale appelée avec le jeton |
| `data-error-callback` | Nom d'une fonction globale appelée en cas d'erreur |

### Avec un framework (React, Vue, Svelte, Angular, Next.js)

Utilisez le paquet navigateur, qui ne contient aucune logique secrète :

```js
import { render } from '@11captcha/browser';

const widget = await render(document.querySelector('#captcha'), {
  server: 'https://captcha.example.com',
  siteKey: '11c_pk_votre_cle_publique',
  onSuccess: token => console.log(token)
});
```

L'objet retourné offre quatre méthodes :

- `getToken()` renvoie le jeton actuel, ou une chaîne vide.
- `execute()` renvoie une promesse qui se résout avec le jeton. Pratique pour le mode invisible.
- `reset()` demande un nouveau défi.
- `destroy()` retire le widget et ses écouteurs.

Dans React, appelez `render` dans un `useEffect` et `destroy` dans la fonction de nettoyage. Le tableau de bord vous donne un exemple complet pour chaque site.

Les paquets se trouvent dans `packages/sdk-browser` et `packages/sdk-server`. Vous pouvez les installer depuis le dossier (`npm install ./packages/sdk-browser`) ou les publier sur votre propre registre.

## Vérifier le jeton côté serveur

C'est l'étape qui compte vraiment. Un jeton reçu avec le formulaire ne prouve rien tant que votre serveur ne l'a pas fait valider. Chaque jeton ne peut être validé qu'une seule fois et expire après la durée réglée pour le site (5 minutes par défaut).

Le paquet serveur s'utilise uniquement côté serveur, car il manipule votre clé secrète. Il refuse de se charger dans un navigateur.

```js
import { verify } from '@11captcha/server';

const ok = await verify({
  server: 'https://captcha.example.com',
  secret: process.env.CAPTCHA_SECRET,
  token: req.body['c11-token']
});

if (!ok) return res.status(400).send('Vérification échouée');
```

Avec Express, un middleware prêt à l'emploi :

```js
import { middleware } from '@11captcha/server';

app.post('/contact', middleware({
  server: 'https://captcha.example.com',
  secret: process.env.CAPTCHA_SECRET,
  expectedHostname: 'www.example.com'
}), (req, res) => {
  res.send('Message envoyé');
});
```

Avec un gestionnaire basé sur `Request` et `Response` (Next.js, Hono, Cloudflare Workers) :

```js
import { protect } from '@11captcha/server';

export const POST = protect({
  server: 'https://captcha.example.com',
  secret: process.env.CAPTCHA_SECRET
}, async request => {
  return Response.json({ ok: true });
});
```

Pour des détails sur la réponse, utilisez `verifyDetailed`. Elle renvoie `success`, la date du défi, le nom d'hôte d'où il a été résolu, et une liste `error-codes` en cas d'échec. L'option `expectedHostname` rejette un jeton obtenu depuis un autre site que le vôtre. En cas de panne du serveur 11Captcha, la vérification échoue par prudence (`network-error`).

Sans le SDK, un appel direct à l'API suffit :

```
curl -X POST https://captcha.example.com/api/siteverify \
  -H "content-type: application/json" \
  -d '{"secret":"11c_sk_...","response":"le_jeton"}'
```

## Les réglages d'un site

Dans CAPTCHA Settings, chaque site a ses propres réglages :

- **Type** : calcul, preuve de travail, invisible ou aléatoire.
- **Difficulté** de 1 à 6. Elle règle l'effort de calcul des types preuve de travail et invisible. À partir de 5, les calculs deviennent des expressions en deux étapes.
- **Thème et langue** du widget.
- **Durée de vie du jeton**, entre 30 et 3600 secondes.
- **Niveau de protection anti-spam** et **limite de défis par minute** (voir ci-dessous).
- **Autoriser localhost**, utile pendant le développement uniquement.

Un aperçu du widget, avec vos réglages, s'affiche à côté du formulaire.

## Protection anti-spam

Les défenses s'empilent. Un robot doit franchir toutes les couches, pas une seule.

- **Contrôle de l'origine.** Un défi n'est délivré qu'aux pages dont le domaine correspond à celui du site.
- **Limites de débit** par adresse et par site, et une limite globale par site (réglable) contre les attaques réparties.
- **Plafond de défis en attente** par adresse, pour empêcher qu'un robot en demande des centaines sans les résoudre.
- **Plafond de jetons délivrés** par adresse et par minute, pour freiner les fermes de résolution.
- **Bannissements progressifs.** Après des échecs répétés, une adresse est bloquée 5 minutes, puis 30 minutes, puis 6 heures.
- **Difficulté adaptative.** Après quelques échecs, la preuve de travail devient plus coûteuse pour cette adresse.
- **Analyse du comportement.** Le widget transmet des signaux (délai, mouvements du pointeur, événements réels ou simulés, langues, écran, champ piège). Le serveur les combine avec les en-têtes de la requête (agent utilisateur, métadonnées Fetch, langue) pour calculer un score de risque. Les outils comme curl ou python-requests, les navigateurs pilotés (WebDriver) et les clics simulés sont refusés.
- **Temps minimal de résolution**, car une réponse instantanée n'est pas humaine.
- **Liste d'adresses bloquées**, par site, avec une adresse IP ou une plage IPv4 comme `203.0.113.0/24`. À gérer dans Sécurité.

Deux niveaux de protection sont proposés. Le niveau Standard convient à la plupart des sites. Le niveau Strict abaisse le seuil de tolérance et ajoute un niveau de difficulté. Il peut gêner de très vieux navigateurs ou des outils d'accessibilité inhabituels. Si vous testez avec Playwright ou Selenium, désactivez « Bloquer les navigateurs automatisés » sur le site de test.

Important si vous utilisez un reverse proxy : les limites reposent sur l'adresse IP du visiteur. Réglez `TRUST_PROXY` sur le nombre de proxys placés devant 11Captcha (souvent 1). Sans cela, tous vos visiteurs partageraient l'adresse du proxy et seraient limités ensemble. Avec une valeur trop haute, un visiteur pourrait falsifier son adresse.

Soyons honnêtes sur les limites : aucun CAPTCHA n'arrête un humain payé pour répondre, ni un robot qui pilote un vrai navigateur de façon très soignée. L'objectif est de rendre le spam automatisé coûteux et peu rentable, pas de le rendre impossible.

## Tableau de bord

- **Overview** : volume de défis, résolutions, vérifications, rejets et blocages, avec un graphique.
- **Websites** : ajout et suppression de sites.
- **API Keys** : clés, régénération, exemples d'intégration.
- **CAPTCHA Settings** : réglages par site et aperçu.
- **Analytics** : détails par jour, par site, sur 7, 30 ou 90 jours.
- **Security** : changement de mot de passe, déconnexion de toutes les sessions, adresses bloquées.
- **Languages** : langue du tableau de bord.
- **System Settings** : version, migrations appliquées, sauvegardes.

## Sauvegardes et restauration

Depuis le tableau de bord (System Settings), vous pouvez créer, télécharger et supprimer des sauvegardes. En ligne de commande :

```
node bin/11captcha.js backup
node bin/11captcha.js backup --no-events
```

L'option `--no-events` exclut les statistiques pour obtenir un fichier plus petit. Les fichiers sont des archives compressées `.json.gz` rangées dans le dossier `backups/`, lisibles uniquement par l'utilisateur du serveur.

Par défaut, une sauvegarde automatique est faite toutes les 24 heures et les 7 plus récentes sont conservées (`BACKUP_INTERVAL_HOURS` et `BACKUP_KEEP`). Mettez `BACKUP_INTERVAL_HOURS=0` pour la désactiver.

Pour restaurer :

```
node bin/11captcha.js restore backups/11captcha-2026-12-01T10-00-00-000Z.json.gz
```

La restauration remplace toutes les données actuelles et demande une confirmation (ajoutez `--yes` pour la sauter). Elle refuse un fichier créé avec une version plus récente de la base. Avec Docker, lancez ces commandes dans le conteneur : `docker compose exec app node bin/11captcha.js backup`.

Une sauvegarde contient les empreintes de vos clés secrètes, vos comptes administrateurs (mots de passe hachés) et le secret de l'application. Traitez-la comme un fichier sensible et copiez-la hors du serveur, car un dossier `backups/` sur la même machine ne vous protège pas d'une panne de disque.

## Migrations et mises à jour

Les migrations SQL sont dans `database/migrations`, numérotées dans l'ordre. Le serveur applique celles qui manquent à chaque démarrage, une par une, dans une transaction. Pour voir où vous en êtes, ou les lancer à la main :

```
node bin/11captcha.js migrate --status
node bin/11captcha.js migrate
```

Pour mettre à jour une installation faite avec Git :

```
node bin/11captcha.js update
```

La commande récupère le code, reconstruit le tableau de bord, crée une sauvegarde de sécurité puis applique les migrations. Redémarrez ensuite le serveur. Avec Docker : `git pull` puis `docker compose up -d --build`.

## Configuration

Toutes les options passent par des variables d'environnement, ou par le fichier `.env`.

| Variable | Rôle | Défaut |
| --- | --- | --- |
| `DATABASE_URL` | Adresse de connexion PostgreSQL | aucun |
| `APP_SECRET` | Secret des sessions, 32 caractères minimum. S'il manque, il est généré et gardé en base | généré |
| `PORT` | Port d'écoute | 3011 |
| `ALLOW_REGISTER` | Autorise la création de comptes après le premier | false |
| `TRUST_PROXY` | Nombre de reverse proxys devant le serveur | 0 |
| `COOKIE_SECURE` | Force l'attribut Secure du cookie de session | false |
| `BACKUP_INTERVAL_HOURS` | Intervalle des sauvegardes automatiques, 0 pour les couper | 24 |
| `BACKUP_KEEP` | Nombre de sauvegardes conservées | 7 |
| `BACKUP_DIR` | Dossier des sauvegardes | `backups` |
| `EVENT_RETENTION_DAYS` | Durée de conservation des statistiques | 365 |

## Sécurité en bref

- La session administrateur vit dans un cookie `HttpOnly` et `SameSite=Strict`, jamais dans le stockage du navigateur. Toute action qui modifie des données exige aussi un en-tête dédié et un contrôle de l'origine.
- Les clés secrètes et les jetons sont stockés sous forme d'empreintes. Les mots de passe sont hachés avec scrypt.
- Un changement de mot de passe ferme les autres sessions.
- Le serveur envoie une politique de sécurité de contenu stricte et les en-têtes usuels de protection.
- Aucune adresse IP n'est enregistrée dans les statistiques. Les jetons ne gardent qu'une empreinte de l'adresse, utilisée pour la vérification optionnelle `remoteip`. Seules les adresses que vous bloquez vous-même sont conservées telles quelles.

Si vous découvrez une faille, ne la publiez pas dans un ticket public : contactez d'abord le mainteneur.

## API REST

La description complète est dans `api/openapi.json`. Les routes publiques, utilisées par le widget et par votre serveur, sont `/api/challenge`, `/api/solve`, `/api/siteverify`, `/api/config` et `/api/locales`. Les autres routes servent le tableau de bord et exigent une session administrateur.

## Développement

Lancer les tests :

```
npm install
npm test
```

Travailler sur le tableau de bord avec rechargement à chaud, pendant que le serveur tourne sur le port 3011 :

```
npm run dev -w dashboard
```

Structure du projet :

```
bin/                  commande 11captcha
packages/
  core/               outils de chiffrement partagés
  challenges/         calcul, preuve de travail, invisible
  server/             API, anti-spam, migrations, sauvegardes
  widget/             widget servi sur /widget.js
  sdk-browser/        paquet @11captcha/browser
  sdk-server/         paquet @11captcha/server
dashboard/            tableau de bord React et TypeScript
database/migrations/  migrations SQL
locales/              traductions
api/                  description OpenAPI
tests/                tests Vitest
```

Pour ajouter une langue, copiez `locales/en.json` vers un nouveau fichier (par exemple `locales/nl.json`), traduisez les valeurs sans toucher aux clés, et renseignez `_name` avec le nom de la langue. Les tests vérifient que toutes les clés sont présentes dans chaque langue.

## Licence

MIT. Voir le fichier `LICENSE`.
