#!/usr/bin/env node

/**
 * 自动化B端示例测试脚本
 * 依次执行各个示例，无需手动交互
 */

const { spawn } = require('child_process');
const path = require('path');

class AutoTestRunner {
  constructor() {
    this.examples = [
      {
        name: '企业注册',
        file: '1-basic-integration/enterprise-registration.js',
        description: '测试企业注册、公钥上传、Webhook配置'
      },
      {
        name: '充值地址生成', 
        file: '1-basic-integration/address-generation.js',
        description: '测试充值地址生成和查询功能'
      },
      {
        name: '支付订单创建',
        file: '1-basic-integration/payment-order.js', 
        description: '测试支付订单创建和管理'
      },
      {
        name: '提现申请',
        file: '1-basic-integration/withdrawal-request.js',
        description: '测试提现申请和状态查询'
      },
      {
        name: '查询操作',
        file: '1-basic-integration/query-operations.js',
        description: '测试各种查询操作'
      }
    ];
    
    this.results = [];
  }

  async runExample(example) {
    return new Promise((resolve) => {
      console.log(`\n🚀 开始执行: ${example.name}`);
      console.log(`📝 描述: ${example.description}`);
      console.log(`📁 文件: ${example.file}`);
      console.log('=' .repeat(60));
      
      const startTime = Date.now();
      const child = spawn('node', [example.file], {
        cwd: __dirname,
        stdio: 'inherit'
      });
      
      child.on('close', (code) => {
        const duration = Date.now() - startTime;
        const result = {
          name: example.name,
          file: example.file,
          success: code === 0,
          duration: duration,
          exitCode: code
        };
        
        this.results.push(result);
        
        console.log('=' .repeat(60));
        if (code === 0) {
          console.log(`✅ ${example.name} 执行成功 (耗时: ${duration}ms)`);
        } else {
          console.log(`❌ ${example.name} 执行失败 (退出码: ${code}, 耗时: ${duration}ms)`);
        }
        console.log('');
        
        resolve(result);
      });
      
      child.on('error', (error) => {
        console.error(`❌ 执行 ${example.name} 时发生错误:`, error.message);
        const result = {
          name: example.name,
          file: example.file,
          success: false,
          duration: Date.now() - startTime,
          error: error.message
        };
        this.results.push(result);
        resolve(result);
      });
    });
  }

  async runAllExamples() {
    console.log('🎯 开始自动化B端示例测试');
    console.log(`📊 总共 ${this.examples.length} 个示例`);
    console.log('⏰ 开始时间:', new Date().toLocaleString());
    console.log('');

    const overallStartTime = Date.now();

    for (let i = 0; i < this.examples.length; i++) {
      const example = this.examples[i];
      console.log(`\n📍 进度: ${i + 1}/${this.examples.length}`);
      
      await this.runExample(example);
      
      // 在示例之间添加短暂延迟
      if (i < this.examples.length - 1) {
        console.log('⏳ 等待 2 秒后继续下一个示例...');
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    const overallDuration = Date.now() - overallStartTime;
    this.printSummary(overallDuration);
  }

  printSummary(totalDuration) {
    console.log('\n' + '='.repeat(80));
    console.log('📊 自动化测试总结报告');
    console.log('='.repeat(80));
    console.log(`⏰ 总耗时: ${totalDuration}ms (${(totalDuration / 1000).toFixed(2)}秒)`);
    console.log(`📈 成功率: ${this.getSuccessRate()}%`);
    console.log('');

    console.log('📋 详细结果:');
    this.results.forEach((result, index) => {
      const status = result.success ? '✅' : '❌';
      const duration = `${result.duration}ms`;
      console.log(`  ${index + 1}. ${status} ${result.name} (${duration})`);
      if (!result.success && result.error) {
        console.log(`     错误: ${result.error}`);
      }
      if (!result.success && result.exitCode !== undefined) {
        console.log(`     退出码: ${result.exitCode}`);
      }
    });

    console.log('');
    const successCount = this.results.filter(r => r.success).length;
    const failCount = this.results.length - successCount;
    
    console.log(`🎯 测试完成: ${successCount} 成功, ${failCount} 失败`);
    
    if (failCount === 0) {
      console.log('🎉 所有示例都执行成功！');
    } else {
      console.log('⚠️  部分示例执行失败，请检查上述错误信息');
    }
    
    console.log('⏰ 结束时间:', new Date().toLocaleString());
    console.log('='.repeat(80));
  }

  getSuccessRate() {
    if (this.results.length === 0) return 0;
    const successCount = this.results.filter(r => r.success).length;
    return Math.round((successCount / this.results.length) * 100);
  }
}

// 主函数
async function main() {
  const runner = new AutoTestRunner();
  
  try {
    await runner.runAllExamples();
    process.exit(0);
  } catch (error) {
    console.error('❌ 自动化测试过程中发生未预期的错误:', error);
    process.exit(1);
  }
}

// 处理中断信号
process.on('SIGINT', () => {
  console.log('\n⚠️  收到中断信号，正在退出...');
  process.exit(1);
});

process.on('SIGTERM', () => {
  console.log('\n⚠️  收到终止信号，正在退出...');
  process.exit(1);
});

// 启动自动化测试
main();
