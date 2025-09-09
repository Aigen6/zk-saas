/**
 * 手动执行数据库迁移脚本
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { sequelize } from '../models';
import { createLogger } from '../utils/logger';

const logger = createLogger('ManualMigration');

async function runMigrationSQL(filename: string) {
  try {
    const migrationPath = join(__dirname, 'migrations', filename);
    const sql = readFileSync(migrationPath, 'utf-8');
    
    logger.info(`开始执行迁移: ${filename}`);
    
    // 执行SQL脚本
    await sequelize.query(sql);
    
    logger.info(`迁移执行成功: ${filename}`);
  } catch (error) {
    logger.error(`迁移执行失败: ${filename}`, error);
    throw error;
  }
}

async function runTransferModesMigration() {
  try {
    logger.info('开始执行转账模式迁移...');

    // 测试数据库连接
    await sequelize.authenticate();
    logger.info('数据库连接测试成功');

    // 执行转账模式迁移
    await runMigrationSQL('002-add-transfer-modes.sql');

    logger.info('转账模式迁移完成');
    process.exit(0);
  } catch (error) {
    logger.error('转账模式迁移失败:', error);
    process.exit(1);
  }
}

// 如果直接运行此文件
if (require.main === module) {
  const migrationName = process.argv[2];
  
  if (migrationName === 'transfer-modes') {
    runTransferModesMigration();
  } else {
    logger.info('使用方法: npm run migrate transfer-modes');
    logger.info('可用的迁移:');
    logger.info('  - transfer-modes: 添加转账模式配置');
    process.exit(1);
  }
}

export { runTransferModesMigration, runMigrationSQL };
