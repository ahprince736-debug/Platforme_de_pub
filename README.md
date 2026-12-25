# ContentFlow

1. `npm install`
2. Copier `.env.example` en `.env` et y coller l'URL de la base PostgreSQL.
3. `npm run db:migrate -- --name init`
4. Remplir `ADMIN_EMAIL` et `ADMIN_PASSWORD` dans `.env`, puis `npm run admin`.
5. `npm run dev` puis ouvrir http://localhost:3000
