#!/usr/bin/env node

/**
 * API调试脚本
 */
require('dotenv').config();
const { BSideClient } = require('./4-utilities/api-client');
const { ConfigManager } = require('./4-utilities/config-manager');

async function debugAPI() {
  console.log('🔧 开始API调试...\n');
  
  // 加载配置
  const config = ConfigManager.load();
  console.log('配置信息:');
  console.log('  API URL:', config.get('api.baseUrl'));
  console.log('  环境变量 SAAS_API_URL:', process.env.SAAS_API_URL);
  console.log('');
  
  // 创建客户端
  const client = new BSideClient(config);
  
  // 测试健康检查
  console.log('1. 测试健康检查...');
  try {
    const healthResult = await client.request('GET', '/health');
    console.log('✅ 健康检查结果:', healthResult);
  } catch (error) {
    console.log('❌ 健康检查失败:', error.message);
  }
  console.log('');
  
  // 测试企业注册
  console.log('2. 测试企业注册...');
  try {
    const registerData = {
      name: `调试企业_${Date.now()}`,
      contactEmail: 'debug@example.com',
      description: '调试用企业'
    };
    
    console.log('注册数据:', registerData);
    const registerResult = await client.registerEnterprise(registerData);
    console.log('✅ 企业注册结果:', registerResult);
  } catch (error) {
    console.log('❌ 企业注册失败:', error.message);
    console.log('错误详情:', error);
  }
}

debugAPI().catch(console.error);
