# CONTEXT — Projet Sukima

Ce fichier sert de mémoire pour reprendre le projet à tout moment.
Si une nouvelle conversation commence, colle ce fichier en premier.

---

## 1. Vue d'ensemble

**Nom** : Sukima
**Type** : Réseau social hybride (JS + Python)
**Propriétaire** : Raijin Kaminari (username GitHub : Black-tempest, username Sukima : adamcamara)
**URL de production** : https://nexa-65xu.onrender.com
**Dépôt GitHub** : https://github.com/Black-tempest/Sukima

**Fonctionnalités** :
- Comptes utilisateurs (login/register)
- Publications avec texte + photo
- Réactions multiples (appui long : ❤️ 😂 😮 😢 😡 👍)
- Commentaires
- Messagerie privée temps réel (WebSocket)
- Chat de groupe
- Stories (24h)
- Groupes publics/privés
- Système de vérification (badge doré ✵)
- Panneau admin sécurisé

---

## 2. Stack technique

**Backend** :
- Python 3.11.11
- Flask 3.0.3
- Flask-SocketIO 5.3.6
- Flask-CORS 4.0.1
- Eventlet 0.36.1
- libsql-experimental 0.0.51 (client Turso)
- requests 2.32.3

**Base de données** :
- Turso (SQLite distribué, gratuit)
- URL : libsql://sukima-black-tempest.aws-eu-west-1.turso.io

**Hébergement** :
- Render (plan gratuit, Frankfurt)
- Service : nexa-65xu

**Frontend** :
- HTML5 + CSS3 + JavaScript vanilla
- Police : Inter (fallback système)
- Thème : sombre (fond #08080f)
- Couleurs : violet #7c5cff + cyan #00d9ff

**Stockage médias** :
- imgbb.com (hébergement externe permanent)
- Clé API : dans variable Render IMGBB_KEY

**App mobile** :
- Capacitor (build APK via GitHub Actions)
- Icône : https://i.ibb.co/KxCGWWPB/1789911673994.jpg

---

## 3. Variables d'environnement Render

À configurer dans Render → Environment :

| KEY | VALUE |
|-----|-------|
| PYTHON_VERSION | 3.11.11 |
| SUKIMA_SECRET | sukima-2026-raijin-secret-x9k2m |
| TURSO_URL | libsql://sukima-black-tempest.aws-eu-west-1.turso.io |
| TURSO_TOKEN | (token Turso, 1 seule fois visible) |
| IMGBB_KEY | dd09b67ae679b946f8e589d7f770f537 |
| OWNER_USERNAME | adamcamara |
| OWNER_KEY | sukima-owner-x9k2m-p7q4w-n8v3b-t6r1y-2026 |

---

## 4. Structure du projet
Sukima/
├── backend/
│   ├── app.py                  Point d'entrée Flask + SocketIO
│   ├── auth.py                 Login/register/session/logout
│   ├── admin.py                Panneau admin (owner only + clé)
│   ├── chat.py                 Messagerie privée
│   ├── posts.py                Publications + likes + commentaires
│   ├── groups.py               Groupes + membres + messages
│   ├── profile.py              Profils + follow + recherche + notifications
│   ├── stories.py              Stories (24h)
│   ├── uploads.py              Upload imgbb
│   ├── database.py             Connexion Turso + requêtes
│   ├── sockets.py              WebSocket temps réel
│   └── utils.py                Helpers (hash, log, tokens)
│
├── templates/
│   ├── base.html               Layout (topbar + bottomnav + overlays)
│   ├── index.html              Landing page
│   ├── login.html              Connexion
│   ├── register.html           Inscription
│   ├── feed.html               Fil d'actualité
│   ├── posts.html              Toutes les publications
│   ├── videos.html             Vidéos
│   ├── chat.html               Messagerie (style Messenger)
│   ├── groups.html             Groupes
│   ├── profile.html            Profil (style Facebook)
│   ├── admin.html              Panneau admin
│   └── 404.html                Page d'erreur
│
├── static/
│   ├── css/
│   │   ├── base.css            Variables + reset + navbar/topbar/bottomnav
│   │   ├── components.css      Boutons, inputs, modales, badge vérifié
│   │   ├── pages.css           Pages (landing, feed, chat, groups, etc.)
│   │   └── profile.css         Profil Facebook-style
│   ├── js/
│   │   ├── app.js              Objet global Sukima + helpers
│   │   ├── feed.js             Feed + réactions multiples
│   │   ├── chat.js             Chat temps réel
│   │   ├── groups.js           Groupes
│   │   ├── profile.js          Profil + upload avatar/cover
│   │   ├── admin.js            Panneau admin
│   │   ├── stories.js          Stories viewer
│   │   └── pwa.js              Installation PWA + Service Worker
│   ├── icons/                  (dossier vide, icône via imgbb)
│   ├── manifest.json           Config PWA
│   └── sw.js                   Service Worker (cache)
│
├── mobile/
│   └── index.html              Splash screen pour l'APK Capacitor
│
├── data/
│   └── .gitkeep                (vide - base sur Turso)
│
├── .github/workflows/
│   └── build-apk.yml           Build APK Android via GitHub Actions
│
├── android/                    Généré automatiquement (config Capacitor)
├── package.json                Config Capacitor + assets
├── capacitor.config.json       Config APK (pointe sur mobile/)
├── requirements.txt            Dépendances Python
├── config.json                 (obsolète - config dans Render)
├── CONTEXT.md                  Ce fichier
├── README.md                   Présentation
└── .gitignore

---

## 5. Base de données (Turso)

**Tables** :

- `users` : id, username, email, password_hash, display_name, avatar, cover, bio, location, verified, created_at
- `sessions` : token, user_id, created_at, expires_at, ip, user_agent, last_seen
- `follows` : follower_id, following_id, created_at
- `posts` : id, user_id, content, image, media_url, media_type, created_at
- `post_likes` : post_id, user_id, reaction, created_at
- `post_comments` : id, post_id, user_id, content, created_at
- `groups_table` : id, name, description, owner_id, is_private, avatar, created_at
- `group_members` : group_id, user_id, role, joined_at
- `group_messages` : id, group_id, user_id, content, created_at
- `private_messages` : id, from_user, to_user, content, is_read, created_at
- `notifications` : id, user_id, type, ref_id, text, is_read, created_at
- `stories` : id, user_id, media_url, media_type, caption, created_at, expires_at
- `story_views` : story_id, user_id, viewed_at
- `login_attempts` : username, attempts, locked_until, last_attempt
- `connection_history` : id, user_id, ip, user_agent, device, created_at
- `password_resets` : token, user_id, expires_at, used, created_at

---

## 6. Conventions de code

**Python** :
- Log via `log("message")` de utils.py (préfixe [SUKIMA])
- Réponses API : `{"ok": true, ...}` ou `{"ok": false, "error": "..."}`
- Chaque blueprint a un `public_user(u)` qui retourne les champs publics
- Toujours inclure `verified` dans public_user
- La base utilise `_run_with_retry()` pour gérer les erreurs Turso

**JavaScript** :
- Objet global : `Sukima` (remplace Nexa)
- Requêtes : `Sukima.get()`, `Sukima.post()`, `Sukima.del()`, `Sukima.upload()`
- Helpers : `Sukima.avatarUrl(user)`, `Sukima.timeAgo(ms)`, `Sukima.escapeHtml(text)`
- Toast : `showToast(message, type)` avec type = success/error/warning/info
- Badge vérifié inline : fonction `verifiedBadgeHtml(verified, size)` avec size = '' ou 'sm' ou 'lg'

**CSS** :
- Variables dans :root (base.css)
- Classes préfixées : `.suk-` pour le profil, `.chat-` pour le chat, `.post-` pour les posts
- Mode sombre par défaut

**Templates** :
- Héritage : `{% extends "base.html" %}`
- Blocs : `{% block title %}`, `{% block content %}`, `{% block scripts %}`

---

## 7. Système de vérification (badge doré)

**Badge** : étoile à 4 branches dans un cercle dégradé doré (#ffe066 → #ffb700 → #ff8800) avec halo animé.

**Où il apparaît** :
- Profil (à côté du nom)
- Feed (à côté du nom de l'auteur)
- Commentaires
- Conversations privées
- Header du chat
- Recherche d'utilisateurs
- Suggestions d'amis

**Comment vérifier un compte** :
1. Va sur `/admin`
2. Entre la clé OWNER_KEY
3. Cherche le compte
4. Clique sur "✵ Vérifier"

**Avantages vérifiés (prévus, pas tous implémentés)** :
- Badge visible partout
- Posts prioritaires dans le feed (ORDER BY u.verified DESC)
- Session 180 jours (au lieu de 30)
- Bio 1000 caractères (au lieu de 300)
- Historique des connexions
- Révocation de sessions
- Récupération email

---

## 8. Système de réactions multiples

**6 emojis** : ❤️ 😂 😮 😢 😡 👍

**Interaction** :
- **Appui simple** sur "Réagir" → envoie ❤️
- **Appui long (450ms)** → ouvre le picker
- **Clic droit** (desktop) → ouvre le picker

**Affichage** :
- Sous la publication : top 3 emojis + total (ex: "❤️😂 3")
- Sur le bouton : ton emoji + "Réagi"

---

## 9. Système admin

**Accès** :
- URL : `/admin`
- Vérification double : compte adamcamara + clé OWNER_KEY
- Clé stockée en sessionStorage (pas persistante)

**Fonctionnalités** :
- Statistiques (users, vérifiés, posts, groupes, messages, stories)
- Liste des utilisateurs (recherche)
- Vérifier/Retirer vérification
- Révoquer sessions utilisateur

**Sécurité à ajouter (TODO)** :
- Limite de tentatives (5 essais → blocage 15 min)
- Logs d'accès admin
- Expiration session admin (30 min)

---

## 10. Déploiement

**Render** :
- Build Command : `pip install -r requirements.txt`
- Start Command : `python backend/app.py`
- Plan : gratuit (Frankfurt)

**Turso** :
- URL et token dans variables d'environnement Render

**GitHub Actions (APK Android)** :
- Déclenché par push sur main
- Fichier : `.github/workflows/build-apk.yml`
- APK disponible dans l'onglet Actions → Artifacts

---

## 11. Problèmes connus

1. **Images qui disparaissent** : les uploads passent par imgbb, mais le retour du code peut ne pas sauvegarder l'URL correctement → à vérifier
2. **Sécurité admin** : à renforcer (limite tentatives, logs, expiration session)
3. **Récupération email** : pas encore implémentée (nécessite Gmail + mot de passe d'application)
4. **Vidéos** : imgbb ne supporte que les images, vidéos à héberger ailleurs (Cloudinary, Streamable)
5. **Uploads /static/uploads/** : l'ancien système est obsolète, tout passe par imgbb

---

## 12. Contacts et références

- **Développeur** : Raijin Kaminari
- **GitHub** : https://github.com/Black-tempest
- **Facebook** : https://www.facebook.com/Adam.Camara.R
- **Render** : https://dashboard.render.com
- **Turso** : https://app.turso.tech
- **imgbb** : https://imgbb.com

---

## 13. Comment reprendre une conversation

1. Coller le contenu de ce fichier en premier message
2. Préciser ce qu'on veut faire (ex: "corriger le problème d'images", "ajouter la récupération email", etc.)
3. Je reprendrai exactement où on en était

---

**Dernière mise à jour** : 23 septembre 2026
**Version** : 1.0
---

## 14. NOTE POUR MOI-MÊME (à lire en premier)

Si tu es une nouvelle instance qui reprend cette conversation :

**L'utilisateur s'appelle Raijin Kaminari.**
- Il travaille **depuis un téléphone Android** (pas de PC)
- Il **colle les fichiers un par un sur GitHub mobile**
- Il n'est **PAS développeur**, il faut tout expliquer simplement
- Il préfère qu'on lui donne **le fichier complet** plutôt que "modifie la ligne X"
- Il parle **français**, réponds-lui en français

**Style de communication qui marche :**
- Direct, court, pas de blabla
- Un fichier à la fois, dis "done" quand c'est fait
- Toujours donner le code COMPLET quand il faut modifier un fichier existant
- Les blocs de code doivent inclure le nom du fichier
- Emojis bienvenus dans les réponses (🤜🤛🙂‍↕️)

**Ce qu'on faisait au moment de la dernière mise à jour :**
- On venait de migrer tous les fichiers backend pour inclure le champ `verified` dans `public_user`
- On venait d'ajouter les **réactions multiples** (6 emojis, appui long)
- On venait de refaire le **chat style Messenger**
- On venait de mettre en place **imgbb** pour les uploads permanents
- Le badge vérifié est **doré** (#ffe066 → #ffb700 → #ff8800)
- **PROBLÈME EN COURS** : les images (avatar, cover, story) s'affichent en **noir** sur le profil, alors qu'elles sont bien uploadées sur imgbb
- **PISTE** : vérifier que le code sauvegarde bien l'URL retournée par imgbb dans la base Turso (colonne `avatar` et `cover` de la table `users`)

**Techniques importantes :**
- `_run_with_retry()` dans database.py est **obligatoire** pour Turso (la connexion se coupe quand inactive)
- `_safe_alter()` ignore les erreurs si la colonne existe déjà (plus fiable que `_column_exists`)
- Turso retourne parfois `last_insert_rowid()` au lieu de `cur.lastrowid` → `execute_last_id()` gère les deux
- Les sessions expirent à 30 jours (`SESSION_DURATION_MS`)
- Le mot de passe utilise PBKDF2-SHA256 avec 100000 itérations
- Le token de session est `secrets.token_urlsafe(32)`

**Pièges rencontrés :**
- Turso ferme les connexions idle → TOUJOURS reconnecter par opération
- `html/templates` ne doit PAS avoir de variables Jinja complexes
- Le `try/catch` de handler.js doit gérer les erreurs `async` avec `.catch()`
- Les uploads imgbb renvoient `data.url` (pas `data.display_url`)
- Ne JAMAIS mettre OWNER_KEY ni TURSO_TOKEN dans le code (uniquement Render)

**Ordre de priorité pour reprendre :**
1. Corriger les images noires (avatar, cover, story)
2. Blindage sécurité admin (limite tentatives + logs + expiration session)
3. Récupération email (mot de passe oublié)
4. Autres fonctionnalités

**Ne pas oublier :**
- L'utilisateur est au Mali (fuseau UTC+0)
- Render plan gratuit = spin-down après 15 min (UptimeRobot recommandé)
- Render Frankfurt = serveur le plus proche

---

**Fin de la note pour moi-même.**
