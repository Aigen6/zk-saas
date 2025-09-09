/**
 * 企业注册示例
 * 展示如何注册新企业、上传公钥、配置基础信息
 */
const colors = require('colors');
const { BSideClient } = require('../4-utilities/api-client');
const { ConfigManager } = require('../4-utilities/config-manager');
const { Logger } = require('../4-utilities/logger');
const { StateManager } = require('../4-utilities/state-manager');

class EnterpriseRegistrationExample {
  constructor() {
    this.config = ConfigManager.load();
    this.logger = new Logger('EnterpriseRegistration');
    this.stateManager = new StateManager();
    
    // 为BSideClient准备正确的配置格式
    const clientConfig = {
      apiUrl: this.config.get('api.baseUrl'),
      timeout: this.config.get('api.timeout'),
      retryCount: this.config.get('api.retryCount'),
      retryDelay: this.config.get('api.retryDelay')
    };
    
    this.client = new BSideClient(clientConfig);
  }

  /**
   * 完整的企业注册流程示例
   */
  async runExample() {
    this.logger.info('🏢 开始企业注册示例...\n');

    try {
      // 步骤1: 注册企业
      const enterprise = await this.registerEnterprise();
      
      // 步骤2: 上传公钥
      await this.uploadPublicKey(enterprise);
      
      // 步骤3: 配置Webhook
      await this.configureWebhook(enterprise);
      
      // 步骤4: 验证企业状态
      await this.verifyEnterpriseStatus(enterprise);
      
      this.logger.success('🎉 企业注册示例完成！');
      return enterprise;

    } catch (error) {
      this.logger.error(`❌ 企业注册失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 步骤1: 注册企业
   */
  async registerEnterprise() {
    this.logger.info('📝 步骤1: 注册企业...');

    const enterpriseData = {
      name: `示例企业_${Date.now()}`,
      contactEmail: 'example@company.com',
      contactPhone: '+86-138-0000-0000',
      businessLicense: `EXAMPLE-LICENSE-${Date.now()}`,
      description: '这是一个集成示例企业',
      supportedChains: ['714'], // BSC主网（SLIP44标准）
      webhookUrl: 'https://your-domain.com/webhook',
      businessType: 'e-commerce'
    };

    this.logger.info('企业信息:');
    this.logger.info(`  名称: ${enterpriseData.name}`);
    this.logger.info(`  邮箱: ${enterpriseData.contactEmail}`);
    this.logger.info(`  类型: ${enterpriseData.businessType}`);
    this.logger.info(`  支持链: ${enterpriseData.supportedChains.join(', ')}\n`);

    const result = await this.client.registerEnterprise(enterpriseData);
    
    if (result.success) {
      const enterprise = result.data;
      
      this.logger.success('✅ 企业注册成功:');
      this.logger.info(`  企业ID: ${enterprise.enterpriseId}`);
      this.logger.info(`  API Key: ${enterprise.apiKey}`);
      this.logger.info(`  状态: ${enterprise.status}\n`);

      // 保存企业凭证供后续使用
      this.client.setCredentials(enterprise.apiKey, enterprise.apiSecret);
      
      // 保存企业状态到文件
      this.stateManager.saveEnterpriseState({
        enterpriseId: enterprise.enterpriseId,
        apiKey: enterprise.apiKey,
        apiSecret: enterprise.apiSecret,
        status: 'registered'
      });
      
      return enterprise;
    } else {
      throw new Error(result.message);
    }
  }

  /**
   * 步骤2: 上传公钥
   */
  async uploadPublicKey(enterprise) {
    this.logger.info('🔑 步骤2: 上传RSA公钥...');

    try {
      // 生成RSA密钥对（实际使用中应该安全存储）
      const keyPair = this.client.generateKeyPair();
      
      // 先设置私钥供签名使用
      this.client.setPrivateKey(keyPair.privateKey);
      
      const result = await this.client.uploadPublicKey(
        keyPair.publicKey,
        '示例企业公钥'
      );

      if (result.success) {
        this.logger.success('✅ 公钥上传成功');
        this.logger.info(`  密钥名称: 示例企业公钥`);
        this.logger.info(`  密钥长度: ${keyPair.publicKey.length} 字符\n`);
        
        // 更新状态文件中的密钥信息
        this.stateManager.updateEnterpriseState({
          publicKey: keyPair.publicKey,
          privateKey: keyPair.privateKey,
          status: 'keys_uploaded'
        });
        
        return keyPair;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 公钥上传失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 步骤3: 配置Webhook
   */
  async configureWebhook(enterprise) {
    this.logger.info('🔗 步骤3: 配置Webhook...');

    const webhookConfig = {
      webhookUrl: 'https://your-domain.com/webhook/zkpay',
      events: ['deposit', 'withdraw', 'collection'],
      secret: 'your-webhook-secret'
    };

    try {
      const result = await this.client.configureWebhook(webhookConfig);
      
      if (result.success) {
        this.logger.success('✅ Webhook配置成功');
        this.logger.info(`  URL: ${webhookConfig.webhookUrl}`);
        this.logger.info(`  事件: ${webhookConfig.events.join(', ')}\n`);
        
        // 测试Webhook连接
        await this.testWebhook();
        
        return result.data;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ Webhook配置失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 测试Webhook连接
   */
  async testWebhook() {
    this.logger.info('🧪 测试Webhook连接...');

    try {
      const result = await this.client.testWebhook();
      
      if (result.success) {
        this.logger.success('✅ Webhook连接测试成功\n');
      } else {
        this.logger.warn(`⚠️  Webhook测试失败: ${result.message}\n`);
      }
    } catch (error) {
      this.logger.warn(`⚠️  Webhook测试异常: ${error.message}\n`);
    }
  }

  /**
   * 步骤4: 验证企业状态
   */
  async verifyEnterpriseStatus(enterprise) {
    this.logger.info('🔍 步骤4: 验证企业状态...');

    try {
      const result = await this.client.getEnterpriseStatus(enterprise.enterpriseId);
      
      if (result.success) {
        const status = result.data;
        
        this.logger.success('✅ 企业状态验证成功:');
        this.logger.info(`  状态: ${status.status}`);
        this.logger.info(`  激活时间: ${status.approvedAt ? new Date(status.approvedAt).toLocaleString() : '未设置'}`);
        this.logger.info(`  支持链数: ${status.supportedChains?.length || 0}`);
        this.logger.info(`  合约部署: ${status.contractsDeployed ? '已部署' : '未部署'}`);
        this.logger.info(`  公钥状态: ${status.publicKeyStatus || '未配置'}\n`);
        
        return status;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 状态验证失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 企业信息更新示例
   */
  async updateEnterpriseExample() {
    this.logger.info('🔄 企业信息更新示例...');

    const updateData = {
      contactEmail: 'updated@company.com',
      contactPhone: '+86-138-1111-1111',
      description: '更新后的企业描述',
      webhookUrl: 'https://new-domain.com/webhook'
    };

    try {
      const result = await this.client.updateEnterprise(updateData);
      
      if (result.success) {
        this.logger.success('✅ 企业信息更新成功');
        this.logger.info(`  新邮箱: ${updateData.contactEmail}`);
        this.logger.info(`  新电话: ${updateData.contactPhone}\n`);
        
        return result.data;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 企业信息更新失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * API凭证重新生成示例
   */
  async regenerateCredentialsExample() {
    this.logger.info('🔑 API凭证重新生成示例...');

    try {
      const result = await this.client.regenerateCredentials();
      
      if (result.success) {
        const newCredentials = result.data;
        
        this.logger.success('✅ API凭证重新生成成功');
        this.logger.info(`  新API Key: ${newCredentials.apiKey}`);
        this.logger.info(`  生成时间: ${newCredentials.generatedAt}\n`);
        
        // 更新客户端凭证
        this.client.setCredentials(newCredentials.apiKey, newCredentials.apiSecret);
        
        return newCredentials;
      } else {
        throw new Error(result.message);
      }
    } catch (error) {
      this.logger.error(`❌ 凭证重新生成失败: ${error.message}`);
      throw error;
    }
  }
}

// 使用示例
async function runExample() {
  const example = new EnterpriseRegistrationExample();
  
  try {
    console.log(colors.cyan('🚀 企业注册集成示例\n'));
    
    // 运行完整注册流程
    const enterprise = await example.runExample();
    
    // 可选: 演示企业信息更新
    if (process.argv.includes('--update')) {
      await example.updateEnterpriseExample();
    }
    
    // 可选: 演示凭证重新生成
    if (process.argv.includes('--regenerate')) {
      await example.regenerateCredentialsExample();
    }
    
    console.log(colors.green('✨ 示例执行完成！'));
    console.log(colors.gray('💡 提示: 使用 --update 参数演示信息更新'));
    console.log(colors.gray('💡 提示: 使用 --regenerate 参数演示凭证重新生成\n'));
    
  } catch (error) {
    console.log(colors.red(`❌ 示例执行失败: ${error.message}`));
    process.exit(1);
  }
}

// 命令行执行
if (require.main === module) {
  runExample();
}

module.exports = { EnterpriseRegistrationExample };
