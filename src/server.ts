import app from './app';
import pool from './config/database';
import { logger } from './utils/logger';
import { isCloudStorageConfigured } from './services/storage.service';
import { runPointsMigration } from './scripts/migratePoints';
import { runSyncMigration } from './scripts/migrateSyncPosMobile';
import { runFullIntegrationMigration } from './scripts/migrateFullIntegration';
import { runMidtransMigration } from './scripts/migrateMidtrans';
import { runUasStandardsMigration } from './scripts/migrateUasStandards';

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // Tes koneksi database MySQL
    await pool.query('SELECT 1');
    logger.info('MySQL Database connected successfully.');

    // Jalankan migrasi kolom dan tabel poin, sinkronisasi POS/Mobile, integrasi penuh, Midtrans & standar UAS
    try {
      await runPointsMigration();
      await runSyncMigration();
      await runFullIntegrationMigration();
      await runMidtransMigration();
      await runUasStandardsMigration();
    } catch (migErr) {
      logger.warn({ err: migErr }, 'Migration warning (ignored if already applied)');
    }

    app.listen(PORT, () => {
      logger.info(
        { imageStorage: isCloudStorageConfigured() ? 'cloudinary' : 'mysql-blob' },
        `Server is running securely on http://localhost:${PORT}`
      );
    });
  } catch (error) {
    logger.error({ err: error }, 'Failed to start server due to database connection error');
    process.exit(1);
  }
}

startServer();
