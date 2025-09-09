#!/usr/bin/env node

/**
 * 测试StateManager功能
 */
require('dotenv').config();
const { StateManager } = require('./4-utilities/state-manager');

async function testStateManager() {
  console.log('🧪 测试StateManager功能...\n');
  
  const stateManager = new StateManager();
  
  // 1. 显示状态摘要
  console.log('1. 当前状态摘要:');
  stateManager.showStateSummary();
  
  // 2. 检查是否有有效状态
  console.log('2. 检查状态有效性:');
  const hasValid = stateManager.hasValidEnterpriseState();
  console.log(`   有效状态: ${hasValid ? '✅ 是' : '❌ 否'}\n`);
  
  // 3. 获取最佳凭证
  console.log('3. 获取最佳凭证:');
  const credentials = stateManager.getBestCredentials();
  if (credentials) {
    console.log(`   来源: ${credentials.source}`);
    console.log(`   API Key: ${credentials.apiKey?.substring(0, 12)}...`);
    console.log(`   API Secret: ${credentials.apiSecret?.substring(0, 8)}...`);
    console.log(`   私钥: ${credentials.privateKey ? '已设置' : '未设置'}`);
  } else {
    console.log('   ❌ 未找到有效凭证');
  }
  console.log('');
  
  // 4. 对比环境变量
  console.log('4. 环境变量凭证:');
  console.log(`   ENTERPRISE_API_KEY: ${process.env.ENTERPRISE_API_KEY?.substring(0, 12)}...`);
  console.log(`   ENTERPRISE_API_SECRET: ${process.env.ENTERPRISE_API_SECRET?.substring(0, 8)}...`);
  console.log('');
}

testStateManager().catch(console.error);
