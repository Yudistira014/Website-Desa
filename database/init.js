require('dotenv').config();
const fs = require('fs').promises;
const mysql = require('mysql2/promise');
const { isPasswordHashed, hashPassword } = require('../src/middlewares/auth');

(async () => {
  try {
    const sql = await fs.readFile(__dirname + '/schema.sql', 'utf8');
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
      multipleStatements: true
    });

    await connection.query(sql);

    const [users] = await connection.query('SELECT id, password FROM web_desa.users');
    for (const u of users) {
      if (u.password && !isPasswordHashed(u.password)) {
        await connection.query('UPDATE web_desa.users SET password = ? WHERE id = ?', [hashPassword(u.password), u.id]);
      }
    }

    console.log('Database initialized successfully (passwords hashed).');
    await connection.end();
  } catch (err) {
    console.error('Failed to initialize database:', err.message);
    process.exit(1);
  }
})();
