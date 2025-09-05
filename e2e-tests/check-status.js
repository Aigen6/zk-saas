/**
 * E2E测试状态检查工具
 * 显示当前测试环境的状态
 */
const colors = require('colors');
const fs = require('fs');
const path = require('path');
const { SaaSApiClient } = require('./utils/api-client');
const { getTestConfig } = require('./config/test-config');

class StatusChecker {
  constructor() {
    this.config = getTestConfig();
    this.apiClient = new SaaSApiClient();
  }

  /**
   * 检查初始化状态
   */
  checkInitializationStatus() {
    console.log(colors.cyan('🔍 检查初始化状态...\n'));

    const checks = [
      {
        name: '管理员初始化',
        file: '1-admin-initialization/bootstrap-result.json',
        description: '管理员账户和Token'
      },
      {
        name: 'Factory部署',
        file: '1-admin-initialization/factory-deployment-result.json',
        description: 'GlobalWalletFactory合约'
      },
      {
        name: 'SQL脚本',
        file: '1-admin-initialization/admin-init.sql',
        description: '数据库初始化脚本'
      }
    ];

    let allInitialized = true;

    for (const check of checks) {
      const filePath = path.join(__dirname, check.file);
      const exists = fs.existsSync(filePath);
      
      if (exists) {
        console.log(colors.green(`✅ ${check.name}: ${check.description}`));
        
        try {
          if (check.file.endsWith('.json')) {
            const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            console.log(colors.gray(`   文件大小: ${fs.statSync(filePath).size} bytes`));
            console.log(colors.gray(`   创建时间: ${data.timestamp || '未知'}`));
          }
        } catch (error) {
          console.log(colors.yellow(`   ⚠️  文件格式错误: ${error.message}`));
        }
      } else {
        console.log(colors.red(`❌ ${check.name}: 文件不存在`));
        console.log(colors.gray(`   期望位置: ${check.file}`));
        allInitialized = false;
      }
      
      console.log();
    }

    return allInitialized;
  }

  /**
   * 检查企业注册状态
   */
  checkEnterpriseStatus() {
    console.log(colors.cyan('🏢 检查企业注册状态...\n'));

    const credentialsPath = path.join(__dirname, '2-b-side-e2e/2.4-b-side-tools/enterprise-credentials.json');
    
    if (fs.existsSync(credentialsPath)) {
      try {
        const credentials = JSON.parse(fs.readFileSync(credentialsPath, 'utf8'));
        
        console.log(colors.green('✅ 发现企业注册信息:'));
        console.log(`   企业ID: ${credentials.enterpriseId}`);
        console.log(`   企业名称: ${credentials.name}`);
        console.log(`   API Key: ${credentials.apiKey.substring(0, 8)}...`);
        console.log(`   状态: ${credentials.status}`);
        console.log(`   注册时间: ${credentials.registeredAt}`);
        console.log(`   测试网络: ${credentials.network}`);
        console.log();
        
        return credentials;
      } catch (error) {
        console.log(colors.red(`❌ 企业凭证文件格式错误: ${error.message}\n`));
        return null;
      }
    } else {
      console.log(colors.yellow('⚠️  未发现企业注册信息'));
      console.log(colors.gray('   运行企业注册: node 2-b-side-e2e/2.4-b-side-tools/enterprise-register.js\n'));
      return null;
    }
  }

  /**
   * 检查SaaS服务状态
   */
  async checkSaaSServiceStatus() {
    console.log(colors.cyan('🌐 检查SaaS服务状态...\n'));

    try {
      const response = await this.apiClient.healthCheck();
      
      console.log(colors.green('✅ SaaS服务运行正常:'));
      console.log(`   状态: ${response.data.status}`);
      console.log(`   版本: ${response.data.version}`);
      console.log(`   运行时间: ${Math.floor(response.data.uptime)}秒`);
      console.log(`   API地址: ${this.config.saasApi.baseUrl}`);
      console.log();
      
      return true;
    } catch (error) {
      console.log(colors.red('❌ SaaS服务不可用:'));
      console.log(`   错误: ${error.message}`);
      console.log(`   API地址: ${this.config.saasApi.baseUrl}`);
      console.log(colors.yellow('   请启动服务: cd /Users/qizhongzhu/zk_saas/saas && npm run dev\n'));
      
      return false;
    }
  }

  /**
   * 检查测试报告
   */
  checkTestReports() {
    console.log(colors.cyan('📊 检查测试报告...\n'));

    const reportDirs = [
      '1-admin-initialization',
      '2-b-side-e2e',
      '3-admin-e2e',
      'test-reports'
    ];

    let totalReports = 0;

    for (const dir of reportDirs) {
      const dirPath = path.join(__dirname, dir);
      
      if (fs.existsSync(dirPath)) {
        const files = fs.readdirSync(dirPath).filter(f => 
          f.includes('report') || f.includes('result') || f.includes('history')
        );
        
        if (files.length > 0) {
          console.log(colors.blue(`📁 ${dir}:`));
          
          files.forEach(file => {
            const filePath = path.join(dirPath, file);
            const stats = fs.statSync(filePath);
            console.log(colors.gray(`   📄 ${file} (${stats.size} bytes, ${stats.mtime.toLocaleString()})`));
            totalReports++;
          });
          
          console.log();
        }
      }
    }

    if (totalReports === 0) {
      console.log(colors.yellow('⚠️  未发现测试报告文件'));
      console.log(colors.gray('   运行测试后将生成相应的报告文件\n'));
    } else {
      console.log(colors.green(`✅ 发现 ${totalReports} 个报告文件\n`));
    }

    return totalReports;
  }

  /**
   * 检查网络配置
   */
  async checkNetworkConfiguration() {
    console.log(colors.cyan('⛓️  检查网络配置...\n'));

    try {
      console.log(colors.blue('📋 当前网络配置:'));
      console.log(`   网络: ${this.config.blockchain.network}`);
      console.log(`   Chain ID: ${this.config.blockchain.chainId}`);
      console.log(`   EVM Chain ID: ${this.config.blockchain.evmChainId}`);
      console.log(`   RPC URL: ${this.config.blockchain.rpcUrl}`);
      console.log(`   浏览器: ${this.config.blockchain.explorerUrl}`);
      
      if (this.config.blockchain.testTokens) {
        console.log('   测试代币:');
        Object.entries(this.config.blockchain.testTokens).forEach(([symbol, address]) => {
          console.log(`     ${symbol}: ${address}`);
        });
      }
      
      console.log();
      
      // 检查网络连接
      const { BlockchainUtils } = require('./utils/blockchain-utils');
      const blockchain = new BlockchainUtils(this.config.blockchain);
      
      try {
        const networkInfo = await blockchain.checkConnection();
        console.log(colors.green('✅ 网络连接正常:'));
        console.log(`   当前区块: ${networkInfo.blockNumber}`);
        console.log(`   确认Chain ID: ${networkInfo.chainId}`);
        console.log();
        
        return true;
      } catch (error) {
        console.log(colors.red(`❌ 网络连接失败: ${error.message}\n`));
        return false;
      }
      
    } catch (error) {
      console.log(colors.red(`❌ 网络配置检查失败: ${error.message}\n`));
      return false;
    }
  }

  /**
   * 生成状态报告
   */
  generateStatusReport() {
    const report = {
      timestamp: new Date().toISOString(),
      network: this.config.blockchain.network,
      chainId: this.config.blockchain.chainId,
      saasApiUrl: this.config.saasApi.baseUrl,
      checks: {
        initialization: this.initializationStatus,
        enterprise: this.enterpriseStatus !== null,
        saasService: this.saasServiceStatus,
        network: this.networkStatus,
        reports: this.reportCount
      }
    };

    const reportPath = path.join(__dirname, `status-report-${Date.now()}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    
    console.log(colors.green(`✅ 状态报告已保存: ${reportPath}`));
    
    return report;
  }

  /**
   * 运行完整状态检查
   */
  async runFullStatusCheck() {
    console.log(colors.cyan('🔍 开始E2E测试环境状态检查...\n'));

    try {
      // 1. 检查初始化状态
      this.initializationStatus = this.checkInitializationStatus();

      // 2. 检查企业状态
      this.enterpriseStatus = this.checkEnterpriseStatus();

      // 3. 检查SaaS服务
      this.saasServiceStatus = await this.checkSaaSServiceStatus();

      // 4. 检查网络配置
      this.networkStatus = await this.checkNetworkConfiguration();

      // 5. 检查测试报告
      this.reportCount = this.checkTestReports();

      // 6. 生成状态汇总
      console.log(colors.cyan('📋 状态汇总:'));
      
      const statusItems = [
        { name: '管理员初始化', status: this.initializationStatus, icon: this.initializationStatus ? '✅' : '❌' },
        { name: '企业注册', status: this.enterpriseStatus !== null, icon: this.enterpriseStatus !== null ? '✅' : '⚠️' },
        { name: 'SaaS服务', status: this.saasServiceStatus, icon: this.saasServiceStatus ? '✅' : '❌' },
        { name: '网络连接', status: this.networkStatus, icon: this.networkStatus ? '✅' : '❌' },
        { name: '测试报告', status: this.reportCount > 0, icon: this.reportCount > 0 ? '✅' : '⚠️' }
      ];

      statusItems.forEach(item => {
        const color = item.status ? colors.green : colors.red;
        console.log(color(`   ${item.icon} ${item.name}`));
      });

      console.log();

      // 7. 提供建议操作
      this.provideSuggestions();

      // 8. 生成状态报告
      const report = this.generateStatusReport();

      return report;

    } catch (error) {
      console.log(colors.red(`❌ 状态检查失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 提供建议操作
   */
  provideSuggestions() {
    console.log(colors.cyan('💡 建议操作:\n'));

    if (!this.initializationStatus) {
      console.log(colors.yellow('🔧 需要执行初始化:'));
      console.log('   bash run-e2e.sh --init-only');
      console.log();
    }

    if (!this.saasServiceStatus) {
      console.log(colors.yellow('🚀 需要启动SaaS服务:'));
      console.log('   cd /Users/qizhongzhu/zk_saas/saas && npm run dev');
      console.log();
    }

    if (!this.enterpriseStatus) {
      console.log(colors.yellow('🏢 建议注册测试企业:'));
      console.log('   node 2-b-side-e2e/2.4-b-side-tools/enterprise-register.js single');
      console.log();
    }

    if (!this.networkStatus) {
      console.log(colors.yellow('⛓️  网络连接问题:'));
      console.log('   检查RPC URL配置');
      console.log('   确认网络连接正常');
      console.log();
    }

    if (this.initializationStatus && this.saasServiceStatus && this.networkStatus) {
      console.log(colors.green('🎯 系统就绪，可以执行测试:'));
      console.log('   bash run-e2e.sh              # 交互式选择');
      console.log('   bash run-e2e.sh --b-side-only # 仅B端测试');
      console.log('   bash run-e2e.sh --admin-only  # 仅管理端测试');
      console.log();
    }
  }
}

// 命令行执行
if (require.main === module) {
  const checker = new StatusChecker();

  checker.runFullStatusCheck().then(() => {
    console.log(colors.green('🎉 状态检查完成！'));
    process.exit(0);
  }).catch(error => {
    console.log(colors.red(`❌ 状态检查失败: ${error.message}`));
    process.exit(1);
  });
}

module.exports = { StatusChecker };
