/**
 * 地址审批测试
 * 测试管理员对收款地址的审批流程
 */
const colors = require('colors');
const { SaaSApiClient } = require('../utils/api-client');
const { CryptoUtils } = require('../utils/crypto-utils');
const { getTestConfig } = require('../config/test-config');
const path = require('path');
const fs = require('fs');

class AddressApprovalTest {
  constructor() {
    this.config = getTestConfig();
    this.apiClient = new SaaSApiClient();
    this.testResults = [];
  }

  /**
   * 加载管理员凭证
   */
  loadAdminCredentials() {
    const bootstrapPath = path.join(__dirname, '../1-admin-initialization/bootstrap-result.json');
    
    if (!fs.existsSync(bootstrapPath)) {
      throw new Error('请先运行管理员初始化脚本');
    }

    return JSON.parse(fs.readFileSync(bootstrapPath, 'utf8'));
  }

  /**
   * 加载企业凭证
   */
  loadEnterpriseCredentials() {
    const credentialsPath = path.join(__dirname, '../2-b-side-e2e/2.4-b-side-tools/enterprise-credentials.json');
    
    if (!fs.existsSync(credentialsPath)) {
      throw new Error('请先运行企业注册脚本');
    }

    return JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));
  }

  /**
   * 创建待审批的收款地址配置
   */
  async createPendingCollectionConfig() {
    console.log(colors.yellow('📝 创建待审批的收款地址配置...'));

    try {
      // 使用企业身份提交配置
      const enterpriseCredentials = this.loadEnterpriseCredentials();
      this.apiClient.setEnterpriseAuth(enterpriseCredentials.apiKey, enterpriseCredentials.apiSecret);

      const collectionConfig = {
        enabled: true,
        targetAddress: CryptoUtils.generateRandomAddress('bsc'), // 生成随机BSC地址
        strategies: [
          {
            tokenId: '0x01',
            tokenSymbol: 'BNB',
            chainId: this.config.blockchain.chainId,
            threshold: '0.1',
            percentage: 85,
            enabled: true
          },
          {
            tokenId: '0x02',
            tokenSymbol: 'USDT',
            chainId: this.config.blockchain.chainId,
            threshold: '100',
            percentage: 90,
            enabled: true
          }
        ]
      };

      console.log(`   目标地址: ${collectionConfig.targetAddress}`);
      console.log(`   策略数量: ${collectionConfig.strategies.length}`);

      // 生成企业签名
      const signature = CryptoUtils.signWithRSA(collectionConfig, 'mock_enterprise_private_key');
      const result = await this.apiClient.configAutoCollection(collectionConfig, signature);

      if (result.success) {
        console.log(colors.green('✅ 收款地址配置已提交，等待管理员审批'));
        console.log(`   配置ID: ${result.data.configId}`);
        console.log(`   状态: ${result.data.targetAddressStatus}\n`);

        return result.data;
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 创建收款地址配置失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 测试管理员查询待审批地址
   */
  async testQueryPendingAddresses() {
    console.log(colors.yellow('🔍 测试查询待审批地址...'));

    try {
      // 使用超级管理员身份
      const adminData = this.loadAdminCredentials();
      const superAdmin = adminData.admins.find(a => a.role === 'super_admin');
      
      const loginResult = await this.apiClient.adminLogin(superAdmin.username, superAdmin.password);
      if (!loginResult.success) throw new Error('管理员登录失败');

      // 查询待审批地址
      const result = await this.apiClient.getPendingCollectionAddresses();

      if (result.success) {
        console.log(colors.green('✅ 查询待审批地址成功:'));
        console.log(`   待审批数量: ${result.data.pending.length}`);
        
        result.data.pending.forEach((config, index) => {
          console.log(`   ${index + 1}. 配置ID: ${config.configId}`);
          console.log(`      目标地址: ${config.targetAddress}`);
          console.log(`      企业ID: ${config.enterpriseId}`);
          console.log(`      提交时间: ${config.submittedAt}`);
        });
        
        console.log();
        return result.data.pending;
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 查询待审批地址失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 测试管理员地址审批
   */
  async testAddressApproval(configId, approved = true) {
    console.log(colors.yellow(`${approved ? '✅' : '❌'} 测试地址审批: ${approved ? '通过' : '拒绝'}...`));

    try {
      // 生成区块链签名数据
      const salt = CryptoUtils.generateSalt();
      const targetAddress = CryptoUtils.generateRandomAddress('bsc');
      const signatureData = targetAddress + salt;
      
      // 生成管理员区块链签名
      const adminPrivateKey = '0x' + CryptoUtils.generateSalt(); // 模拟管理员私钥
      const blockchainSignature = CryptoUtils.signEthereumMessage(signatureData, adminPrivateKey);

      const approvalData = {
        approved,
        reason: approved ? '地址验证通过，符合安全要求' : '地址格式不正确或存在安全风险',
        salt: approved ? salt : null,
        blockchainSignature: approved ? blockchainSignature : null
      };

      console.log(`   配置ID: ${configId}`);
      console.log(`   审批结果: ${approved ? '通过' : '拒绝'}`);
      console.log(`   审批原因: ${approvalData.reason}`);
      
      if (approved) {
        console.log(`   盐值: ${salt.substring(0, 16)}...`);
        console.log(`   区块链签名: ${blockchainSignature.substring(0, 20)}...`);
      }

      const result = await this.apiClient.signCollectionAddress(
        configId,
        approvalData.approved,
        approvalData.reason,
        approvalData.salt,
        approvalData.blockchainSignature
      );

      if (result.success) {
        console.log(colors.green(`✅ 地址审批${approved ? '通过' : '拒绝'}成功`));
        console.log(`   更新时间: ${result.data.updatedAt}`);
        console.log(`   审批人: ${result.data.approvedBy || result.data.rejectedBy}\n`);

        this.testResults.push({
          configId,
          approved,
          success: true,
          timestamp: new Date()
        });

        return result.data;
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 地址审批失败: ${error.message}`));
      
      this.testResults.push({
        configId,
        approved,
        success: false,
        error: error.message,
        timestamp: new Date()
      });
      
      throw error;
    }
  }

  /**
   * 测试不同角色的审批权限
   */
  async testApprovalPermissions() {
    console.log(colors.cyan('🛡️  测试审批权限边界...\n'));

    const adminData = this.loadAdminCredentials();
    const testConfigId = 'test_config_' + Date.now();

    // 测试超级管理员权限
    await this.testRoleApprovalPermission(
      adminData.admins.find(a => a.role === 'super_admin'),
      testConfigId,
      true,
      '超级管理员应该能审批'
    );

    // 测试地址审批员权限
    await this.testRoleApprovalPermission(
      adminData.admins.find(a => a.role === 'address_approver'),
      testConfigId,
      true,
      '地址审批员应该能审批'
    );

    // 测试只读管理员权限
    await this.testRoleApprovalPermission(
      adminData.admins.find(a => a.role === 'read_only_admin'),
      testConfigId,
      false,
      '只读管理员不应该能审批'
    );
  }

  /**
   * 测试特定角色的审批权限
   */
  async testRoleApprovalPermission(admin, configId, shouldSucceed, description) {
    console.log(colors.yellow(`🔐 测试 ${admin.role} 审批权限...`));

    try {
      // 登录指定角色
      const loginResult = await this.apiClient.adminLogin(admin.username, admin.password);
      if (!loginResult.success) throw new Error('登录失败');

      // 尝试审批
      try {
        await this.testAddressApproval(configId, true);
        
        if (shouldSucceed) {
          console.log(colors.green(`✅ ${description} - 权限正确`));
        } else {
          console.log(colors.red(`❌ ${description} - 权限控制失败`));
        }
        
      } catch (error) {
        if (!shouldSucceed && error.response?.status === 403) {
          console.log(colors.green(`✅ ${description} - 权限控制正确`));
        } else if (shouldSucceed) {
          console.log(colors.red(`❌ ${description} - 权限异常: ${error.message}`));
        } else {
          console.log(colors.yellow(`⚠️  ${description} - 非权限错误: ${error.message}`));
        }
      }

      await this.apiClient.adminLogout();

    } catch (error) {
      console.log(colors.red(`❌ ${admin.role} 权限测试失败: ${error.message}`));
    }

    console.log();
  }

  /**
   * 运行完整的地址审批测试流程
   */
  async runFullApprovalTest() {
    console.log(colors.cyan('🎯 开始完整地址审批测试...\n'));

    try {
      // 步骤1: 创建待审批配置
      const pendingConfig = await this.createPendingCollectionConfig();

      // 步骤2: 查询待审批地址
      const pendingList = await this.testQueryPendingAddresses();

      // 步骤3: 执行审批操作
      if (pendingList && pendingList.length > 0) {
        const configToApprove = pendingList[0];
        
        // 测试通过审批
        await this.testAddressApproval(configToApprove.configId, true);
        
        // 创建另一个配置用于拒绝测试
        const anotherConfig = await this.createPendingCollectionConfig();
        await this.testAddressApproval(anotherConfig.configId, false);
      }

      // 步骤4: 测试权限边界
      await this.testApprovalPermissions();

      // 步骤5: 生成测试报告
      this.generateApprovalTestReport();

    } catch (error) {
      console.log(colors.red(`❌ 完整审批测试失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 生成审批测试报告
   */
  generateApprovalTestReport() {
    const totalTests = this.testResults.length;
    const successTests = this.testResults.filter(t => t.success).length;
    const approvedTests = this.testResults.filter(t => t.approved && t.success).length;
    const rejectedTests = this.testResults.filter(t => !t.approved && t.success).length;

    console.log(colors.cyan('\n📋 地址审批测试报告:'));
    console.log(`   总测试数: ${totalTests}`);
    console.log(`   成功测试: ${colors.green(successTests)}`);
    console.log(`   失败测试: ${colors.red(totalTests - successTests)}`);
    console.log(`   通过审批: ${colors.green(approvedTests)}`);
    console.log(`   拒绝审批: ${colors.blue(rejectedTests)}`);
    console.log(`   成功率: ${(successTests / totalTests * 100).toFixed(2)}%\n`);

    // 保存详细报告
    const report = {
      testType: 'address_approval',
      timestamp: new Date().toISOString(),
      network: this.config.blockchain.network,
      summary: {
        total: totalTests,
        success: successTests,
        approved: approvedTests,
        rejected: rejectedTests,
        successRate: (successTests / totalTests * 100).toFixed(2)
      },
      details: this.testResults
    };

    const reportPath = path.join(__dirname, `address-approval-report-${Date.now()}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    
    console.log(colors.green(`✅ 详细报告已保存: ${reportPath}`));
    
    return report;
  }

  /**
   * 压力测试：批量审批
   */
  async stressTestApprovals(batchSize = 5) {
    console.log(colors.cyan(`⚡ 开始审批压力测试: ${batchSize} 个配置...\n`));

    try {
      // 登录超级管理员
      const adminData = this.loadAdminCredentials();
      const superAdmin = adminData.admins.find(a => a.role === 'super_admin');
      
      const loginResult = await this.apiClient.adminLogin(superAdmin.username, superAdmin.password);
      if (!loginResult.success) throw new Error('管理员登录失败');

      // 创建批量待审批配置
      console.log(colors.yellow(`📝 创建 ${batchSize} 个待审批配置...`));
      
      const pendingConfigs = [];
      for (let i = 0; i < batchSize; i++) {
        try {
          const config = await this.createPendingCollectionConfig();
          pendingConfigs.push(config);
          console.log(colors.green(`   ✅ 配置 ${i + 1}/${batchSize} 已创建`));
        } catch (error) {
          console.log(colors.red(`   ❌ 配置 ${i + 1}/${batchSize} 创建失败: ${error.message}`));
        }
      }

      console.log();

      // 批量审批
      console.log(colors.yellow(`⚡ 开始批量审批 ${pendingConfigs.length} 个配置...`));
      
      const startTime = Date.now();
      const approvalResults = [];

      for (let i = 0; i < pendingConfigs.length; i++) {
        const config = pendingConfigs[i];
        const shouldApprove = i % 2 === 0; // 交替通过/拒绝
        
        try {
          await this.testAddressApproval(config.configId, shouldApprove);
          approvalResults.push({ success: true, approved: shouldApprove });
          console.log(colors.green(`   ✅ 审批 ${i + 1}/${pendingConfigs.length} 完成`));
        } catch (error) {
          approvalResults.push({ success: false, error: error.message });
          console.log(colors.red(`   ❌ 审批 ${i + 1}/${pendingConfigs.length} 失败`));
        }
      }

      const endTime = Date.now();
      const duration = endTime - startTime;
      
      // 统计结果
      const successCount = approvalResults.filter(r => r.success).length;
      const approvedCount = approvalResults.filter(r => r.success && r.approved).length;
      const rejectedCount = approvalResults.filter(r => r.success && !r.approved).length;

      console.log(colors.cyan('\n📊 压力测试结果:'));
      console.log(`   总配置数: ${batchSize}`);
      console.log(`   创建成功: ${pendingConfigs.length}`);
      console.log(`   审批成功: ${successCount}`);
      console.log(`   通过审批: ${colors.green(approvedCount)}`);
      console.log(`   拒绝审批: ${colors.blue(rejectedCount)}`);
      console.log(`   总耗时: ${duration}ms`);
      console.log(`   平均耗时: ${(duration / batchSize).toFixed(2)}ms/配置\n`);

      await this.apiClient.adminLogout();

      return {
        total: batchSize,
        created: pendingConfigs.length,
        processed: successCount,
        approved: approvedCount,
        rejected: rejectedCount,
        duration,
        avgTime: duration / batchSize
      };

    } catch (error) {
      console.log(colors.red(`❌ 审批压力测试失败: ${error.message}`));
      throw error;
    }
  }
}

// 命令行执行
if (require.main === module) {
  const approvalTest = new AddressApprovalTest();

  async function runTest() {
    try {
      const mode = process.argv[2] || 'full';
      
      switch (mode) {
        case 'full':
          await approvalTest.runFullApprovalTest();
          break;
        case 'stress':
          const batchSize = parseInt(process.argv[3]) || 5;
          await approvalTest.stressTestApprovals(batchSize);
          break;
        case 'create':
          await approvalTest.createPendingCollectionConfig();
          break;
        case 'query':
          await approvalTest.testQueryPendingAddresses();
          break;
        case 'approve':
          const configId = process.argv[3];
          if (!configId) {
            console.log(colors.red('❌ 请提供配置ID'));
            process.exit(1);
          }
          await approvalTest.testAddressApproval(configId, true);
          break;
        default:
          console.log(colors.yellow('用法:'));
          console.log('  node address-approval-test.js full           # 完整审批流程测试');
          console.log('  node address-approval-test.js stress [size]  # 压力测试');
          console.log('  node address-approval-test.js create         # 仅创建待审批配置');
          console.log('  node address-approval-test.js query          # 仅查询待审批');
          console.log('  node address-approval-test.js approve <id>   # 审批指定配置');
          process.exit(1);
      }

      console.log(colors.green('🎉 地址审批测试完成！'));

    } catch (error) {
      console.log(colors.red(`❌ 地址审批测试失败: ${error.message}`));
      process.exit(1);
    }
  }

  runTest();
}

module.exports = { AddressApprovalTest };
