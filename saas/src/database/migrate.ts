/**
 * 数据库迁移脚本
 */
import { sequelize } from '../models';
import { createLogger } from '../utils/logger';

const logger = createLogger('Migration');

async function runMigrations() {
  try {
    logger.info('开始数据库迁移...');

    // 测试数据库连接
    await sequelize.authenticate();
    logger.info('数据库连接测试成功');

    // 同步数据库结构
    await sequelize.sync({ force: false, alter: true });
    logger.info('数据库结构同步完成');

    logger.info('数据库迁移完成');
    process.exit(0);
  } catch (error) {
    logger.error('数据库迁移失败:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  runMigrations();
}

export default runMigrations;

