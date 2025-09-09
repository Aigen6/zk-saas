#!/usr/bin/env node

/**
 * 真实BSC主网ZKPay隐私转账测试启动脚本
 * 
 * 使用说明:
 * 1. 向operator地址转入足够的BNB和TUSDT
 * 2. 运行此脚本开始真实转账测试
 * 
 * Operator地址: 0xaFc82D291399D2575B114eE48299c3e3f9Fb2230
 * 需要资金:
 * - BNB: 0.1 (用于gas费)
 * - TUSDT: 15000 (用于转账测试)
 */

const SimpleTransferTest = require('./simple-transfer-test');

async function main() {
  console.log('🚀 启动真实BSC主网ZKPay隐私转账测试');
  console.log('');
  console.log('⚠️  重要提醒:');
  console.log('   - 此测试将使用真实的BSC主网');
  console.log('   - 将消耗真实的BNB和TUSDT');
  console.log('   - Operator地址: 0xaFc82D291399D2575B114eE48299c3e3f9Fb2230');
  console.log('');
  
  // 等待用户确认
  const readline = require('readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  
  const confirmed = await new Promise((resolve) => {
    rl.question('确认已向operator地址转入足够资金并继续测试? (y/N): ', (answer) => {
      rl.close();
      resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes');
    });
  });
  
  if (!confirmed) {
    console.log('❌ 测试已取消');
    process.exit(0);
  }
  
  console.log('✅ 开始执行真实转账测试...\n');
  
  const test = new SimpleTransferTest();
  
  try {
    await test.runCompleteTest();
    console.log('\n🎉 真实转账测试完成！');
  } catch (error) {
    console.error('\n❌ 真实转账测试失败:', error.message);
    console.error('详细错误信息:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch(console.error);
}

