#!/usr/bin/env node

/**
 * 签名调试脚本
 */
require('dotenv').config();
const { BSideClient } = require('./4-utilities/api-client');
const { ConfigManager } = require('./4-utilities/config-manager');
const { StateManager } = require('./4-utilities/state-manager');

async function debugSignature() {
  console.log('🔐 开始签名调试...\\n');
  
  // 加载配置和状态
  const config = ConfigManager.load();
  const stateManager = new StateManager();
  const credentials = stateManager.getBestCredentials();
  
  console.log('1. 凭证信息:');
  console.log(`   API Key: ${credentials.apiKey?.substring(0, 12)}...`);
  console.log(`   API Secret: ${credentials.apiSecret?.substring(0, 8)}...`);
  console.log(`   私钥: ${credentials.privateKey ? '已设置' : '未设置'}`);
  console.log('');
  
  // 创建客户端
  const clientConfig = {
    apiUrl: config.get('api.baseUrl'),
    timeout: config.get('api.timeout'),
    retryCount: config.get('api.retryCount'),
    retryDelay: config.get('api.retryDelay')
  };
  
  const client = new BSideClient(clientConfig);
  client.setCredentials(credentials.apiKey, credentials.apiSecret);
  client.setPrivateKey(credentials.privateKey);
  
  console.log('2. 测试签名生成:');
  
  // 模拟充值地址生成的签名数据
  const testData = {
    uid: 'exampleuser001', // 只包含字母和数字
    chainId: '97', // 字符串格式
    tokenId: '0x01'
  };
  
  try {
    // 手动构建签名数据（模拟signedRequest内部逻辑）
    const timestamp = Date.now().toString();
    const nonce = require('./4-utilities/crypto-utils').CryptoUtils.generateNonce();
    
    const signatureData = {
      ...testData,
      timestamp,
      nonce,
      apiKey: credentials.apiKey
    };
    
    console.log('   签名数据:', signatureData);
    
    // 生成签名字符串
    const { CryptoUtils } = require('./4-utilities/crypto-utils');
    const signatureString = CryptoUtils.buildSignatureString(signatureData);
    console.log('   签名字符串:', signatureString);
    
    // 生成签名
    const signature = CryptoUtils.signWithRSA(signatureData, credentials.privateKey);
    console.log('   生成的签名:', signature.substring(0, 20) + '...');
    
    console.log('\\n3. 测试API调用:');
    
    // 测试实际的API调用
    const result = await client.generateDepositAddress(testData.uid, testData.chainId, testData.tokenId);
    console.log('✅ 充值地址生成成功:', result);
    
  } catch (error) {
    console.log('❌ 签名测试失败:', error.message);
    console.log('   错误详情:', error.stack);
  }
}

debugSignature().catch(console.error);
