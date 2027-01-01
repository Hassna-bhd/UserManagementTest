# Wonderful & Co --- User Management

Application web de gestion des utilisateurs et des activités de
Wonderful & Co. Le projet s'appuie sur **React**, **TypeScript**,
**Vite** et **Supabase**, avec un déploiement frontend sur **Vercel** et
un dépôt de code sur **GitHub**.

## Sommaire

-   [Présentation](#présentation)
-   [Fonctionnalités](#fonctionnalités)
-   [Technologies](#technologies)
-   [Architecture générale](#architecture-générale)
-   [Installation locale](#installation-locale)
-   [Configuration des variables
    d'environnement](#configuration-des-variables-denvironnement)
-   [Base de données et migrations](#base-de-données-et-migrations)
-   [Déploiement](#déploiement)
-   [Sécurité](#sécurité)
-   [Contribution](#contribution)

## Présentation

Wonderful & Co --- User Management est une application destinée à
centraliser la gestion des comptes et des profils des utilisateurs.
L'application utilise Supabase pour l'authentification et les services
de données, tandis que l'interface est développée avec React et
TypeScript.

Le système distingue notamment les rôles **ADMIN**, **MENTOR** et
**INTERN**. Les pages et les accès disponibles peuvent varier selon le
rôle de l'utilisateur.

## Fonctionnalités

Les fonctionnalités implémentées dans le projet comprennent notamment :

-   Authentification avec Supabase.
-   Inscription et connexion des utilisateurs.
-   Réinitialisation du mot de passe.
-   Gestion des profils utilisateurs.
-   Gestion des rôles et des statuts des comptes.
-   Espaces et tableaux de bord adaptés aux rôles.
-   Gestion des utilisateurs côté administration.
-   Gestion de données liées aux cohortes, au mentorat, aux projets et
    aux activités.
-   Notifications et rapports, selon les modules activés.
-   Suppression définitive d'un utilisateur, avec traitement des
    références liées afin de préserver l'intégrité des données.

> Les fonctionnalités réellement accessibles dépendent des pages, des
> droits et des migrations présents dans la version déployée.

## Technologies

  Domaine                       Technologies
  ----------------------------- -------------------------
  Interface                     React, TypeScript
  Outil de développement        Vite
  Navigation                    React Router
  Formulaires                   React Hook Form
  Validation                    Zod
  Traduction                    i18next / react-i18next
  Backend et authentification   Supabase
  Base de données               PostgreSQL (Supabase)
  Hébergement frontend          Vercel
  Gestion du code               Git et GitHub
  Automatisation                GitHub Actions

## Architecture générale

Le projet est organisé autour de trois parties :

1.  **Frontend** : interface React/TypeScript, pages, composants et
    navigation.
2.  **Supabase** : authentification, base de données PostgreSQL,
    stockage et fonctions Edge.
3.  **CI/CD** : workflows GitHub Actions pour automatiser les contrôles,
    les migrations et le déploiement des fonctions selon leur
    configuration.

Les chemins exacts peuvent varier selon l'organisation actuelle du
dépôt.

## Installation locale

### Prérequis

-   Node.js (version LTS recommandée).
-   npm.
-   Un projet Supabase auquel vous avez accès.
-   Git.

### Étapes

Clonez le dépôt :

``` bash
git clone https://github.com/Hassna-bhd/Wonderful-Co-User-Management.git
cd Wonderful-Co-User-Management
```

Installez les dépendances :

``` bash
npm install
```

Créez le fichier `.env.local` à la racine du frontend, au même niveau
que son `package.json`, puis renseignez les variables nécessaires (voir
la section suivante).

Démarrez le serveur de développement :

``` bash
npm run dev
```

Pour créer une version de production :

``` bash
npm run build
```

Pour prévisualiser localement la version compilée :

``` bash
npm run preview
```

> Si le frontend se trouve dans un sous-dossier, exécutez les commandes
> depuis ce dossier. Vérifiez les scripts disponibles dans le
> `package.json` avant d'utiliser une commande.

## Configuration des variables d'environnement

Le frontend a besoin des informations publiques de connexion à Supabase.
Avec Vite, les variables exposées au navigateur utilisent généralement
le préfixe `VITE_`.

Exemple de fichier `.env.local` :

``` env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Remplacez les valeurs d'exemple par celles de votre projet Supabase.

**Important :** - Ne publiez jamais de clé `service_role`, de mot de
passe ou de secret dans le frontend. - Ne commitez pas `.env.local`. -
Configurez les variables nécessaires dans les paramètres du projet
Vercel pour le déploiement. - Les secrets utilisés par les fonctions
Edge et les workflows GitHub Actions doivent être stockés dans les
secrets appropriés, jamais dans le code source.

## Base de données et migrations

Les évolutions du schéma Supabase sont suivies dans le dossier de
migrations du projet.

Avant d'appliquer une migration en production :

1.  Vérifiez le contenu de la migration.
2.  Exécutez les contrôles ou le workflow de prévisualisation
    disponibles.
3.  Vérifiez que le projet Supabase ciblé est bien le projet de
    production attendu.
4.  Appliquez la migration uniquement après validation.
5.  Contrôlez le résultat dans Supabase.

Les migrations de production peuvent modifier les tables, les relations,
les contraintes et les politiques RLS. Elles doivent donc être examinées
avant leur application.

## Déploiement

### Frontend --- Vercel

1.  Connectez le dépôt GitHub à Vercel.
2.  Sélectionnez le dossier du frontend comme répertoire racine si le
    projet est organisé en plusieurs dossiers.
3.  Configurez les variables d'environnement Supabase.
4.  Vérifiez la commande de build et le dossier de sortie définis par
    Vite.
5.  Déployez l'application.
6.  Après le déploiement, testez au minimum la connexion, la navigation
    et les pages protégées.

### Backend --- Supabase

Les fonctions Edge et les migrations sont gérées côté Supabase. Le dépôt
peut inclure des workflows GitHub Actions dédiés à leur déploiement.
Consultez les fichiers de workflow dans `.github/workflows/` pour
connaître les déclencheurs, les secrets requis et les étapes exactes.

## Sécurité

-   L'authentification est gérée par Supabase Auth.
-   Les accès aux données doivent être protégés par les politiques **Row
    Level Security (RLS)** de Supabase.
-   Les contrôles de rôle réalisés dans l'interface ne remplacent pas
    les autorisations côté base de données et backend.
-   Les opérations administratives sensibles doivent être exécutées côté
    serveur, dans une fonction Edge ou un mécanisme backend sécurisé.
-   Les secrets ne doivent jamais être intégrés au code frontend ou
    publiés dans Git.
-   Toute modification des politiques RLS, des fonctions SQL ou des clés
    étrangères doit être testée avant son application en production.

## Contribution

Pour contribuer :

1.  Créez une branche dédiée à votre modification.
2.  Effectuez les changements nécessaires.
3.  Testez l'application localement.
4.  Vérifiez que le build de production passe.
5.  Ouvrez une Pull Request en décrivant clairement les modifications.

## Licence

Aucune licence open source n'est indiquée ici. Toute réutilisation ou
redistribution du code doit être autorisée par les propriétaires du
projet.
