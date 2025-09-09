#!/usr/bin/env node

/**
 * ZK SaaS B端用户集成示例主入口
 * 提供交互式菜单，方便用户选择和运行不同的示例
 */
const colors = require('colors');
const readline = require('readline');
const { ConfigManager } = require('./4-utilities/config-manager');
const { Logger } = require('./4-utilities/logger');

// 加载环境变量
require('dotenv').config();

class ExampleRunner {
  constructor() {
    this.config = ConfigManager.load();
    this.logger = new Logger('ExampleRunner');
    
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    // 示例菜单配置
    this.examples = {
      basic: {
        title: '基础集成示例',
        items: [
          { key: '1', name: '企业注册', file: '1-basic-integration/enterprise-registration.js' },
          { key: '2', name: '充值地址生成', file: '1-basic-integration/address-generation.js' },
          { key: '3', name: '支付订单创建', file: '1-basic-integration/payment-order.js' },
          { key: '4', name: '提现申请', file: '1-basic-integration/withdrawal-request.js' },
          { key: '5', name: '查询操作', file: '1-basic-integration/query-operations.js' }
        ]
      },
      webhooks: {
        title: 'Webhook示例',
        items: [
          { key: '6', name: 'Webhook模拟', file: '1-basic-integration/webhook-simulation.js' },
          { key: '7', name: 'Webhook测试', file: '1-basic-integration/webhook-test.js' }
        ]
      },
      utilities: {
        title: '工具和调试',
        items: [
          { key: '8', name: 'API调试', file: 'debug-api.js' },
          { key: '9', name: '签名调试', file: 'debug-signature.js' },
          { key: '10', name: '自动测试', file: 'auto-test.js' }
        ]
      }
    };
  }

  /**
   * 启动交互式菜单
   */
  async start() {
    console.clear();
    this.printWelcome();
    
    try {
      // 检查配置
      await this.checkConfiguration();
      
      // 显示主菜单
      await this.showMainMenu();
      
    } catch (error) {
      this.logger.error(`启动失败: ${error.message}`);
      process.exit(1);
    }
  }

  /**
   * 打印欢迎信息
   */
  printWelcome() {
    console.log(colors.cyan('╔══════════════════════════════════════════════════════════════╗'));
    console.log(colors.cyan('║                    ZK SaaS B端用户集成示例                    ║'));
    console.log(colors.cyan('║                                                              ║'));
    console.log(colors.cyan('║  本示例集合展示了如何集成ZK SaaS平台的各项功能，包括：        ║'));
    console.log(colors.cyan('║  • 企业注册和认证                                            ║'));
    console.log(colors.cyan('║  • 充值地址生成、查询和管理                                  ║'));
    console.log(colors.cyan('║  • 支付订单创建和处理                                        ║'));
    console.log(colors.cyan('║  • 提现申请和状态监控                                        ║'));
    console.log(colors.cyan('║  • 自动归集和批量操作                                        ║'));
    console.log(colors.cyan('║  • Webhook集成和实时通知                                     ║'));
    console.log(colors.cyan('║                                                              ║'));
    console.log(colors.cyan('╚══════════════════════════════════════════════════════════════╝'));
    console.log();
  }

  /**
   * 检查配置
   */
  async checkConfiguration() {
    this.logger.info('🔧 检查配置...');
    
    // 显示当前环境
    console.log(colors.blue(`当前环境: ${this.config.getEnvironment()}`));
    console.log(colors.blue(`API地址: ${this.config.get('api.baseUrl')}`));
    console.log(colors.blue(`区块链网络: ${this.config.get('blockchain.network')}`));
    console.log();

    // 检查必要配置
    const hasApiKey = this.config.has('enterprise.apiKey') && this.config.get('enterprise.apiKey');
    const hasPrivateKey = this.config.has('enterprise.privateKey') && this.config.get('enterprise.privateKey');

    if (!hasApiKey || !hasPrivateKey) {
      console.log(colors.yellow('⚠️  警告: 企业认证信息未配置'));
      console.log(colors.gray('   某些示例可能无法正常运行'));
      console.log(colors.gray('   请参考 config/example.env 配置环境变量'));
      console.log();
    } else {
      console.log(colors.green('✅ 企业认证信息已配置'));
      console.log();
    }
  }

  /**
   * 显示主菜单
   */
  async showMainMenu() {
    while (true) {
      console.log(colors.cyan('🚀 请选择要运行的示例:'));
      console.log();

      // 显示所有分类和示例
      for (const [category, config] of Object.entries(this.examples)) {
        console.log(colors.yellow(`${config.title}:`));
        for (const item of config.items) {
          console.log(`  ${colors.green(item.key)}. ${item.name}`);
        }
        console.log();
      }

      console.log(colors.magenta('其他选项:'));
      console.log(`  ${colors.green('c')}. 显示配置信息`);
      console.log(`  ${colors.green('h')}. 显示帮助`);
      console.log(`  ${colors.green('q')}. 退出`);
      console.log();

      const choice = await this.askQuestion('请输入选项: ');
      
      if (choice.toLowerCase() === 'q') {
        break;
      } else if (choice.toLowerCase() === 'c') {
        this.showConfiguration();
      } else if (choice.toLowerCase() === 'h') {
        this.showHelp();
      } else {
        await this.runExample(choice);
      }
    }

    this.rl.close();
    console.log(colors.green('👋 感谢使用ZK SaaS B端集成示例！'));
  }

  /**
   * 运行指定的示例
   */
  async runExample(choice) {
    // 查找对应的示例
    let selectedExample = null;
    
    for (const category of Object.values(this.examples)) {
      for (const item of category.items) {
        if (item.key === choice) {
          selectedExample = item;
          break;
        }
      }
      if (selectedExample) break;
    }

    if (!selectedExample) {
      console.log(colors.red('❌ 无效的选项，请重新选择\n'));
      return;
    }

    console.log(colors.cyan(`\n🔄 运行示例: ${selectedExample.name}...\n`));

    try {
      // 动态加载并运行示例
      const examplePath = `./${selectedExample.file}`;
      
      // 检查文件是否存在
      const fs = require('fs');
      const path = require('path');
      const fullPath = path.join(__dirname, selectedExample.file);
      
      if (!fs.existsSync(fullPath)) {
        console.log(colors.red(`❌ 示例文件不存在: ${selectedExample.file}`));
        console.log(colors.gray('   该示例可能尚未实现\n'));
        return;
      }

      // 清除require缓存以确保使用最新状态
      const exampleFullPath = path.join(__dirname, selectedExample.file);
      delete require.cache[require.resolve(exampleFullPath)];
      
      // 运行示例
      const exampleModule = require(examplePath);
      
      // 如果模块导出了类，实例化并运行
      if (exampleModule && typeof exampleModule === 'object') {
        const ExampleClass = Object.values(exampleModule)[0];
        if (typeof ExampleClass === 'function') {
          const instance = new ExampleClass();
          if (typeof instance.runExample === 'function') {
            await instance.runExample();
          }
        }
      }
      
    } catch (error) {
      console.log(colors.red(`❌ 运行示例失败: ${error.message}`));
      this.logger.error(`示例运行错误: ${selectedExample.name}`, { error: error.message, stack: error.stack });
    }

    // 等待用户确认后返回菜单
    await this.askQuestion(colors.gray('\n按回车键返回主菜单...'));
    console.clear();
    this.printWelcome();
  }

  /**
   * 显示配置信息
   */
  showConfiguration() {
    console.log(colors.cyan('\n🔧 当前配置信息:'));
    console.log('═'.repeat(60));
    
    const config = this.config.getSafeConfig();
    
    console.log(colors.yellow('环境配置:'));
    console.log(`  环境: ${this.config.getEnvironment()}`);
    console.log(`  API地址: ${config.api.baseUrl}`);
    console.log(`  请求超时: ${config.api.timeout}ms`);
    console.log();

    console.log(colors.yellow('区块链配置:'));
    console.log(`  网络: ${config.blockchain.network}`);
    console.log(`  链ID: ${config.blockchain.chainId}`);
    console.log(`  RPC URL: ${config.blockchain.rpcUrl}`);
    console.log();

    console.log(colors.yellow('企业配置:'));
    console.log(`  API Key: ${config.enterprise.apiKey || '未配置'}`);
    console.log(`  API Secret: ${config.enterprise.apiSecret || '未配置'}`);
    console.log(`  私钥: ${config.enterprise.privateKey || '未配置'}`);
    console.log();

    console.log(colors.yellow('日志配置:'));
    console.log(`  级别: ${config.logging.level}`);
    console.log(`  格式: ${config.logging.format}`);
    console.log(`  文件: ${config.logging.file || '无'}`);
    console.log();
  }

  /**
   * 显示帮助信息
   */
  showHelp() {
    console.log(colors.cyan('\n📖 使用帮助:'));
    console.log('═'.repeat(60));
    
    console.log(colors.yellow('快速开始:'));
    console.log('1. 复制 config/example.env 为 .env');
    console.log('2. 填入您的企业API密钥和私钥');
    console.log('3. 运行 npm run setup 初始化环境');
    console.log('4. 选择相应的示例开始测试');
    console.log();

    console.log(colors.yellow('示例分类说明:'));
    console.log('• 基础集成示例: 展示核心功能的基本用法');
    console.log('• 高级功能示例: 展示高级特性和配置');
    console.log('• 完整工作流示例: 展示真实业务场景的集成');
    console.log('• 工具和配置: 辅助工具和配置管理');
    console.log();

    console.log(colors.yellow('环境变量配置:'));
    console.log('• ENTERPRISE_API_KEY: 企业API密钥');
    console.log('• ENTERPRISE_API_SECRET: 企业API密钥');
    console.log('• ENTERPRISE_PRIVATE_KEY: RSA私钥（PEM格式）');
    console.log('• SAAS_API_URL: SaaS API地址');
    console.log('• NODE_ENV: 运行环境（development/production）');
    console.log();

    console.log(colors.yellow('常用命令:'));
    console.log('• npm run setup: 初始化环境');
    console.log('• npm run example:enterprise: 运行企业注册示例');
    console.log('• npm run health: 检查系统健康状态');
    console.log('• npm run clean: 清理日志和报告');
    console.log();

    console.log(colors.yellow('获取帮助:'));
    console.log('• 文档: https://docs.zkpay.com');
    console.log('• 社区: https://community.zkpay.com');
    console.log('• 支持: support@zkpay.com');
    console.log();
  }

  /**
   * 询问用户输入
   */
  askQuestion(question) {
    return new Promise((resolve) => {
      this.rl.question(question, (answer) => {
        resolve(answer.trim());
      });
    });
  }
}

// 主程序入口
async function main() {
  const runner = new ExampleRunner();
  
  // 处理命令行参数
  const args = process.argv.slice(2);
  
  if (args.length > 0) {
    const command = args[0];
    
    switch (command) {
      case '--help':
      case '-h':
        runner.showHelp();
        process.exit(0);
        break;
      case '--config':
      case '-c':
        runner.showConfiguration();
        process.exit(0);
        break;
      case '--version':
      case '-v':
        console.log(`ZK SaaS B端集成示例 v${require('./package.json').version}`);
        process.exit(0);
        break;
      default:
        console.log(colors.red(`未知命令: ${command}`));
        console.log('使用 --help 查看帮助信息');
        process.exit(1);
    }
  }

  // 启动交互式菜单
  await runner.start();
}

// 错误处理
process.on('uncaughtException', (error) => {
  console.error(colors.red('未捕获的异常:'), error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error(colors.red('未处理的Promise拒绝:'), reason);
  process.exit(1);
});

// 优雅退出
process.on('SIGINT', () => {
  console.log(colors.yellow('\n👋 程序已退出'));
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log(colors.yellow('\n👋 程序已终止'));
  process.exit(0);
});

// 运行主程序
if (require.main === module) {
  main().catch((error) => {
    console.error(colors.red('程序启动失败:'), error);
    process.exit(1);
  });
}

module.exports = { ExampleRunner };
