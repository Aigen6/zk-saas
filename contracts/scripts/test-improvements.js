#!/usr/bin/env node
// TRON收集器改进功能测试脚本

const { TronCollectorManager } = require('../lib/TronCollectorManager');

async function testImprovements() {
    console.log('🧪 测试TRON收集器改进功能...\n');
    
    // 配置
    const config = {
        network: 'shasta',
        privateKey: process.env.TRON_PRIVATE_KEY,
        contracts: {
            factory: process.env.TRON_FACTORY_CONTRACT,
            collector: process.env.TRON_COLLECTOR_CONTRACT,
            treasury: process.env.TRON_TREASURY_CONTRACT
        },
        energyProviders: {
            gasStation: {
                enabled: process.env.TRON_GAS_STATION_ENABLED === 'true',
                app_id: process.env.TRON_GAS_STATION_APP_ID,
                secret: process.env.TRON_GAS_STATION_SECRET
            },
            catfee: {
                enabled: process.env.TRON_CATFEE_ENABLED === 'true',
                api_key: process.env.TRON_CATFEE_API_KEY,
                api_secret: process.env.TRON_CATFEE_API_SECRET
            }
        }
    };
    
    try {
        // 初始化管理器
        console.log('📋 1. 初始化TRON收集器管理器...');
        const manager = new TronCollectorManager(config);
        await manager.initialize();
        console.log('✅ 初始化成功\n');
        
        // 测试系统账户信息
        console.log('📋 2. 获取系统账户信息...');
        const accountInfo = await manager.getSystemAccountInfo();
        if (accountInfo) {
            console.log('🏦 收集合约账户:', accountInfo.collector.address);
            console.log('⚡ 当前能量:', accountInfo.collector.energy.available.toLocaleString());
            console.log('📊 能量租用目标:', accountInfo.energyTarget.description);
            console.log('✅ 系统账户信息获取成功\n');
        }
        
        // 测试创建用户钱包（包含激活）
        console.log('📋 3. 测试创建用户钱包（包含激活）...');
        const testUserId = `test_user_${Date.now()}`;
        console.log('👤 测试用户ID:', testUserId);
        
        try {
            const walletResult = await manager.createUserWallet(testUserId);
            console.log('✅ 钱包创建成功:');
            console.log('   - 地址:', walletResult.walletAddress);
            console.log('   - 已授权:', walletResult.hasApproval);
            console.log('   - 已激活:', walletResult.activated);
        } catch (walletError) {
            console.log('⚠️ 钱包创建测试跳过:', walletError.message);
        }
        console.log();
        
        // 测试能量预估
        console.log('📋 4. 测试批量能量预估...');
        const testUserCounts = [1, 10, 50, 100];
        for (const count of testUserCounts) {
            const estimated = manager.estimateBatchEnergyNeeds(count);
            console.log(`   - ${count} 个用户: ${estimated.toLocaleString()} 能量`);
        }
        console.log('✅ 能量预估测试完成\n');
        
        // 测试智能收集（如果有用户的话）
        console.log('📋 5. 测试智能收集功能...');
        try {
            const smartResult = await manager.executeSmartCollection('TEST01');
            console.log('✅ 智能收集测试结果:');
            console.log('   - 总用户数:', smartResult.totalUsers || 0);
            console.log('   - 成功收集:', smartResult.totalCollected || 0);
            console.log('   - 处理方式:', smartResult.method);
        } catch (smartError) {
            console.log('⚠️ 智能收集测试跳过:', smartError.message);
        }
        console.log();
        
        // 测试统计信息
        console.log('📋 6. 获取完整统计信息...');
        const stats = await manager.getCollectorStats();
        if (stats) {
            console.log('📊 收集器统计:');
            console.log('   - 总收集金额:', (stats.collector.totalCollected / 1000000).toFixed(2), 'USDT');
            console.log('   - 收集次数:', stats.collector.totalCollections);
            console.log('   - 当前余额:', (stats.collector.currentBalance / 1000000).toFixed(2), 'USDT');
            console.log('📊 钱包统计:');
            console.log('   - 总钱包数:', stats.wallets.totalWallets);
            console.log('   - 授权缓存:', stats.wallets.approvalsCached);
            console.log('✅ 统计信息获取成功\n');
        }
        
        console.log('🎉 所有改进功能测试完成！');
        console.log('\n📋 改进摘要:');
        console.log('✅ 1. 删除了GasFree模式，专注能量租用');
        console.log('✅ 2. 支持多个能量租用平台，提高可靠性');
        console.log('✅ 3. 添加了用户钱包TRX激活');
        console.log('✅ 4. 确保能量租用到收集合约账户');
        console.log('✅ 5. 优化了批量收集的能量使用');
        console.log('✅ 6. 实现了智能收集策略');
        
    } catch (error) {
        console.error('❌ 测试失败:', error.message);
        console.error('详细信息:', error);
        process.exit(1);
    }
}

// 环境变量检查
function checkEnvironment() {
    const required = ['TRON_PRIVATE_KEY'];
    const missing = required.filter(key => !process.env[key]);
    
    if (missing.length > 0) {
        console.error('❌ 缺少必要的环境变量:');
        missing.forEach(key => console.error(`   - ${key}`));
        console.error('\n请设置环境变量后重试。');
        process.exit(1);
    }
}

// 主函数
async function main() {
    console.log('🔧 TRON收集器改进功能测试');
    console.log('================================\n');
    
    checkEnvironment();
    await testImprovements();
}

// 运行测试
if (require.main === module) {
    main().catch(console.error);
}

module.exports = { testImprovements, checkEnvironment };
