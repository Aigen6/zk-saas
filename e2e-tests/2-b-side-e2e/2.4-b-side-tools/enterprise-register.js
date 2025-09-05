/**
 * 企业注册工具
 * 专门用于测试企业注册流程
 */
const colors = require('colors');
const { SaaSApiClient } = require('../../utils/api-client');
const { getTestConfig } = require('../../config/test-config');
const path = require('path');
const fs = require('fs');

class EnterpriseRegistrationTool {
  constructor() {
    this.config = getTestConfig();
    this.apiClient = new SaaSApiClient();
  }

  /**
   * 注册测试企业
   */
  async registerTestEnterprise(enterpriseData = null) {
    console.log(colors.cyan('🏢 开始企业注册测试...\n'));

    try {
      // 使用默认测试数据或用户提供的数据
      const defaultData = {
        name: `E2E测试企业_${Date.now()}`,
        contactEmail: 'test@e2eenterprise.com',
        contactPhone: '+86-138-0000-0000',
        businessLicense: `TEST-LICENSE-${Date.now()}`,
        description: '用于E2E测试的模拟企业',
        supportedChains: [this.config.blockchain.chainId],
        webhookUrl: 'https://webhook.site/test-e2e-webhook',
        businessType: 'e-commerce'
      };

      const registrationData = enterpriseData || defaultData;

      console.log(colors.yellow('📋 企业注册信息:'));
      console.log(`   企业名称: ${registrationData.name}`);
      console.log(`   联系邮箱: ${registrationData.contactEmail}`);
      console.log(`   联系电话: ${registrationData.contactPhone}`);
      console.log(`   营业执照: ${registrationData.businessLicense}`);
      console.log(`   支持链: ${registrationData.supportedChains.join(', ')}`);
      console.log(`   Webhook: ${registrationData.webhookUrl}\n`);

      // 执行注册
      console.log(colors.yellow('🚀 提交企业注册申请...'));
      const result = await this.apiClient.registerEnterprise(registrationData);

      if (result.success) {
        const enterprise = result.data;
        
        console.log(colors.green('✅ 企业注册成功!'));
        console.log(`   企业ID: ${enterprise.enterpriseId}`);
        console.log(`   API Key: ${enterprise.apiKey}`);
        console.log(`   API Secret: ${enterprise.apiSecret.substring(0, 16)}...`);
        console.log(`   状态: ${enterprise.status}`);
        console.log(`   创建时间: ${enterprise.createdAt}\n`);

        // 保存企业凭证
        const credentialsPath = path.join(__dirname, 'enterprise-credentials.json');
        const credentials = {
          enterpriseId: enterprise.enterpriseId,
          apiKey: enterprise.apiKey,
          apiSecret: enterprise.apiSecret,
          name: registrationData.name,
          status: enterprise.status,
          registeredAt: new Date().toISOString(),
          network: this.config.blockchain.network,
          chainId: this.config.blockchain.chainId
        };

        fs.writeFileSync(credentialsPath, JSON.stringify(credentials, null, 2));
        console.log(colors.green(`✅ 企业凭证已保存: ${credentialsPath}`));

        // 验证注册状态
        await this.verifyEnterpriseStatus(enterprise.enterpriseId);

        return credentials;

      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 企业注册失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 验证企业状态
   */
  async verifyEnterpriseStatus(enterpriseId) {
    console.log(colors.yellow('🔍 验证企业状态...'));

    try {
      const result = await this.apiClient.getEnterpriseStatus(enterpriseId);
      
      if (result.success) {
        const status = result.data;
        
        console.log(colors.green('✅ 企业状态验证成功:'));
        console.log(`   状态: ${status.status}`);
        console.log(`   激活时间: ${status.activatedAt || '未激活'}`);
        console.log(`   支持链数: ${status.supportedChains.length}`);
        console.log(`   合约部署状态: ${status.contractsDeployed ? '已部署' : '未部署'}\n`);

        return status;
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 企业状态验证失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 批量注册多个企业
   */
  async registerMultipleEnterprises(count = 3) {
    console.log(colors.cyan(`🏭 批量注册 ${count} 个测试企业...\n`));

    const enterprises = [];
    
    for (let i = 0; i < count; i++) {
      try {
        const enterpriseData = {
          name: `批量测试企业_${i + 1}`,
          contactEmail: `batch${i + 1}@test.com`,
          contactPhone: `+86-138-0000-${(i + 1).toString().padStart(4, '0')}`,
          businessLicense: `BATCH-LICENSE-${i + 1}`,
          description: `批量测试企业 #${i + 1}`,
          supportedChains: [this.config.blockchain.chainId],
          webhookUrl: `https://webhook.site/batch-test-${i + 1}`,
          businessType: 'testing'
        };

        console.log(colors.yellow(`📝 注册企业 ${i + 1}/${count}: ${enterpriseData.name}`));
        
        const credentials = await this.registerTestEnterprise(enterpriseData);
        enterprises.push(credentials);
        
        console.log(colors.green(`✅ 企业 ${i + 1} 注册完成\n`));
        
        // 避免请求过快
        if (i < count - 1) {
          await this.sleep(2000);
        }

      } catch (error) {
        console.log(colors.red(`❌ 企业 ${i + 1} 注册失败: ${error.message}\n`));
      }
    }

    // 保存批量注册结果
    const batchResultPath = path.join(__dirname, `batch-enterprises-${Date.now()}.json`);
    fs.writeFileSync(batchResultPath, JSON.stringify(enterprises, null, 2));
    
    console.log(colors.green(`✅ 批量注册完成: ${enterprises.length}/${count} 成功`));
    console.log(colors.green(`✅ 批量结果已保存: ${batchResultPath}\n`));

    return enterprises;
  }

  /**
   * 测试企业信息更新
   */
  async testEnterpriseUpdate() {
    console.log(colors.cyan('🔄 测试企业信息更新...\n'));

    try {
      // 加载企业凭证
      const credentialsPath = path.join(__dirname, 'enterprise-credentials.json');
      if (!fs.existsSync(credentialsPath)) {
        throw new Error('请先注册企业');
      }

      const credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));
      this.apiClient.setEnterpriseAuth(credentials.apiKey, credentials.apiSecret);

      // 更新企业信息
      const updateData = {
        contactEmail: 'updated@e2eenterprise.com',
        contactPhone: '+86-138-1111-1111',
        description: '已更新的E2E测试企业描述',
        webhookUrl: 'https://webhook.site/updated-e2e-webhook'
      };

      console.log(colors.yellow('📝 更新企业信息...'));
      const result = await this.apiClient.updateEnterprise(updateData);

      if (result.success) {
        console.log(colors.green('✅ 企业信息更新成功:'));
        console.log(`   新邮箱: ${updateData.contactEmail}`);
        console.log(`   新电话: ${updateData.contactPhone}`);
        console.log(`   新Webhook: ${updateData.webhookUrl}\n`);
        return result.data;
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 企业信息更新失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 测试API凭证重新生成
   */
  async testCredentialsRegeneration() {
    console.log(colors.cyan('🔑 测试API凭证重新生成...\n'));

    try {
      // 加载企业凭证
      const credentialsPath = path.join(__dirname, 'enterprise-credentials.json');
      if (!fs.existsSync(credentialsPath)) {
        throw new Error('请先注册企业');
      }

      const credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));
      this.apiClient.setEnterpriseAuth(credentials.apiKey, credentials.apiSecret);

      console.log(colors.yellow('🔄 重新生成API凭证...'));
      const result = await this.apiClient.regenerateCredentials();

      if (result.success) {
        const newCredentials = result.data;
        
        console.log(colors.green('✅ API凭证重新生成成功:'));
        console.log(`   新API Key: ${newCredentials.apiKey}`);
        console.log(`   新API Secret: ${newCredentials.apiSecret.substring(0, 16)}...`);
        console.log(`   生成时间: ${newCredentials.generatedAt}\n`);

        // 更新保存的凭证
        credentials.apiKey = newCredentials.apiKey;
        credentials.apiSecret = newCredentials.apiSecret;
        credentials.regeneratedAt = new Date().toISOString();
        
        fs.writeFileSync(credentialsPath, JSON.stringify(credentials, null, 2));
        console.log(colors.green('✅ 新凭证已保存'));

        return newCredentials;
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ API凭证重新生成失败: ${error.message}`));
      throw error;
    }
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 命令行执行
if (require.main === module) {
  const tool = new EnterpriseRegistrationTool();

  async function runTool() {
    try {
      const mode = process.argv[2] || 'single';
      
      switch (mode) {
        case 'single':
          await tool.registerTestEnterprise();
          break;
        case 'batch':
          const count = parseInt(process.argv[3]) || 3;
          await tool.registerMultipleEnterprises(count);
          break;
        case 'update':
          await tool.testEnterpriseUpdate();
          break;
        case 'regenerate':
          await tool.testCredentialsRegeneration();
          break;
        default:
          console.log(colors.yellow('用法:'));
          console.log('  node enterprise-register.js single           # 注册单个企业');
          console.log('  node enterprise-register.js batch [count]    # 批量注册企业');
          console.log('  node enterprise-register.js update          # 测试企业信息更新');
          console.log('  node enterprise-register.js regenerate      # 测试凭证重新生成');
          process.exit(1);
      }

      console.log(colors.green('🎉 企业注册工具执行完成！'));

    } catch (error) {
      console.log(colors.red(`❌ 企业注册工具执行失败: ${error.message}`));
      process.exit(1);
    }
  }

  runTool();
}

module.exports = { EnterpriseRegistrationTool };
