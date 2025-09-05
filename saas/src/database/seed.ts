/**
 * 数据库种子数据脚本
 */
import { Enterprise } from '../models';
import { WEBHOOK_EVENTS } from '../types';
import { CryptoUtils } from '../utils/crypto';
import { createLogger } from '../utils/logger';

const logger = createLogger('Seeder');

async function seedDatabase() {
  try {
    logger.info('开始插入种子数据...');

    // 创建测试企业
    const testEnterprise = await Enterprise.findOrCreate({
      where: { apiKey: 'test' },
      defaults: {
        name: '测试企业',
        apiKey: 'test',
        apiSecret: 'test_secret_123456',
        webhookEvents: Object.values(WEBHOOK_EVENTS),
        webhookRetryCount: 3,
        webhookTimeout: 30000,
        status: 'active',
      }
    });

    if (testEnterprise[1]) {
      logger.info('创建测试企业成功');
      
      // 生成系统密钥对
      const { publicKey: systemPublicKey, privateKey: systemPrivateKey } = CryptoUtils.generateRSAKeyPair();
      
      await testEnterprise[0].update({
        systemPublicKey,
        systemPrivateKey,
      });
      
      logger.info('生成系统密钥对成功');
    } else {
      logger.info('测试企业已存在，跳过创建');
    }

    // 可以在这里添加更多种子数据
    // 例如：Token配置、链配置等

    logger.info('种子数据插入完成');
    process.exit(0);
  } catch (error) {
    logger.error('种子数据插入失败:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  seedDatabase();
}

export default seedDatabase;

