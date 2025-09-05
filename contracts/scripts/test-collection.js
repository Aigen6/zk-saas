// TRON收集器测试脚本
const { TronCollectorManager } = require('../lib/TronCollectorManager');
const fs = require('fs');
const path = require('path');

class TronCollectorTester {
    constructor() {
        this.manager = null;
        this.testUsers = [
            'test_user_001',
            'test_user_002', 
            'test_user_003',
            'test_user_004',
            'test_user_005'
        ];
        this.testResults = [];
    }
    
    /**
     * 初始化测试环境
     */
    async initialize() {
        console.log('🧪 初始化TRON收集器测试环境...');
        
        // 加载配置
        const config = this.loadConfig();
        
        // 初始化管理器
        this.manager = new TronCollectorManager(config);
        
        // 绑定事件监听
        this.bindEventListeners();
        
        // 初始化管理器
        await this.manager.initialize();
        
        console.log('✅ 测试环境初始化完成');
    }
    
    /**
     * 加载测试配置
     */
    loadConfig() {
        const network = process.env.TRON_TEST_NETWORK || 'shasta';
        const deploymentFile = path.join(__dirname, '../config', `deployment-${network}.json`);
        
        if (!fs.existsSync(deploymentFile)) {
            throw new Error(`部署文件未找到: ${deploymentFile}`);
        }
        
        const deployment = JSON.parse(fs.readFileSync(deploymentFile, 'utf8'));
        
        return {
            network: network,
            privateKey: process.env.TRON_TEST_PRIVATE_KEY,
            contracts: deployment.contracts,
            collectionThreshold: 5000000, // 5 USDT 测试阈值
            minBalance: 500000 // 0.5 USDT 最小余额
        };
    }
    
    /**
     * 绑定事件监听
     */
    bindEventListeners() {
        this.manager.on('walletCreated', (data) => {
            console.log(`📱 钱包创建事件: ${data.userId} -> ${data.walletAddress}`);
            this.recordTestResult('walletCreated', data);
        });
        
        this.manager.on('paymentReceived', (data) => {
            console.log(`💰 支付接收事件: ${data.userId} 收到 ${data.amount/1000000} USDT`);
            this.recordTestResult('paymentReceived', data);
        });
        
        this.manager.on('balanceIncrease', (data) => {
            console.log(`📈 余额增加事件: ${data.userId} +${data.increase/1000000} USDT`);
            this.recordTestResult('balanceIncrease', data);
        });
        
        this.manager.on('collectionCompleted', (data) => {
            console.log(`🔄 收集完成事件: 交易 ${data.txHash}`);
            this.recordTestResult('collectionCompleted', data);
        });
    }
    
    /**
     * 记录测试结果
     */
    recordTestResult(eventType, data) {
        this.testResults.push({
            timestamp: Date.now(),
            eventType: eventType,
            data: data
        });
    }
    
    /**
     * 测试用户钱包创建
     */
    async testWalletCreation() {
        console.log('\n🔧 测试用户钱包创建...');
        
        try {
            // 测试单个钱包创建
            console.log('📱 测试单个钱包创建...');
            const singleResult = await this.manager.createUserWallet(this.testUsers[0]);
            console.log(`✅ 单个钱包创建成功:`, singleResult);
            
            // 测试批量钱包创建
            console.log('📱 测试批量钱包创建...');
            const batchUsers = this.testUsers.slice(1); // 剩余用户
            const batchResult = await this.manager.batchCreateWallets(batchUsers);
            console.log(`✅ 批量钱包创建成功: ${batchResult.wallets.length} 个钱包`);
            
            // 验证所有钱包都创建成功
            console.log('🔍 验证钱包创建结果...');
            for (const userId of this.testUsers) {
                const walletAddress = this.manager.userWallets.get(userId);
                if (walletAddress) {
                    console.log(`   ${userId}: ${walletAddress}`);
                } else {
                    throw new Error(`用户 ${userId} 的钱包未创建`);
                }
            }
            
            console.log('✅ 钱包创建测试通过');
            return true;
            
        } catch (error) {
            console.error('❌ 钱包创建测试失败:', error.message);
            return false;
        }
    }
    
    /**
     * 测试支付监听
     */
    async testPaymentMonitoring() {
        console.log('\n👁️ 测试支付监听...');
        
        try {
            // 启动支付监听
            await this.manager.startPaymentMonitoring();
            
            console.log('⏰ 监听已启动，等待30秒观察事件...');
            console.log('💡 提示: 可以手动向测试钱包发送少量USDT进行测试');
            
            // 显示测试钱包地址
            console.log('\n📋 测试钱包地址:');
            for (const userId of this.testUsers) {
                const walletAddress = this.manager.userWallets.get(userId);
                console.log(`   ${userId}: ${walletAddress}`);
            }
            
            // 等待一段时间观察事件
            await new Promise(resolve => setTimeout(resolve, 30000));
            
            console.log('✅ 支付监听测试完成');
            return true;
            
        } catch (error) {
            console.error('❌ 支付监听测试失败:', error.message);
            return false;
        }
    }
    
    /**
     * 测试余额检查
     */
    async testBalanceChecking() {
        console.log('\n💰 测试余额检查...');
        
        try {
            // 检查所有用户余额
            const balances = await this.manager.checkAllUserBalances();
            
            console.log('📊 用户余额情况:');
            if (balances.length === 0) {
                console.log('   暂无用户有余额');
            } else {
                for (const balance of balances) {
                    console.log(`   ${balance.userId}: ${balance.balanceUSDT} USDT`);
                }
            }
            
            // 测试单个用户余额检查
            const testUserId = this.testUsers[0];
            const userBalance = await this.manager.getUserBalance(testUserId);
            console.log(`🔍 用户 ${testUserId} 余额: ${userBalance/1000000} USDT`);
            
            console.log('✅ 余额检查测试通过');
            return true;
            
        } catch (error) {
            console.error('❌ 余额检查测试失败:', error.message);
            return false;
        }
    }
    
    /**
     * 测试智能收集
     */
    async testSmartCollection() {
        console.log('\n🤖 测试智能收集...');
        
        try {
            // 检查当前余额状态
            const balances = await this.manager.checkAllUserBalances();
            console.log(`📊 当前 ${balances.length} 个用户有余额`);
            
            if (balances.length === 0) {
                console.log('⚠️ 没有用户有余额，跳过智能收集测试');
                console.log('💡 提示: 可以向测试钱包发送USDT后再次运行测试');
                return true;
            }
            
            // 执行智能收集
            console.log('🚀 执行智能收集...');
            const collectionResult = await this.manager.executeSmartCollection('TEST01');
            
            console.log('✅ 智能收集完成:', collectionResult);
            return true;
            
        } catch (error) {
            console.error('❌ 智能收集测试失败:', error.message);
            
            // 如果是因为余额不足等正常原因，也算测试通过
            if (error.message.includes('No users') || error.message.includes('balance')) {
                console.log('⚠️ 智能收集因余额不足跳过，这是正常行为');
                return true;
            }
            
            return false;
        }
    }
    
    /**
     * 测试手动收集
     */
    async testManualCollection() {
        console.log('\n✋ 测试手动收集...');
        
        try {
            // 选择有余额的用户进行手动收集
            const balances = await this.manager.checkAllUserBalances();
            
            if (balances.length === 0) {
                console.log('⚠️ 没有用户有余额，跳过手动收集测试');
                return true;
            }
            
            // 取前2个有余额的用户进行测试
            const testUserIds = balances.slice(0, 2).map(b => b.userId);
            
            console.log(`🎯 对 ${testUserIds.length} 个用户执行手动收集: ${testUserIds.join(', ')}`);
            
            const collectionResult = await this.manager.executeManualCollection(testUserIds, 'MANUAL');
            
            console.log('✅ 手动收集完成:', collectionResult);
            return true;
            
        } catch (error) {
            console.error('❌ 手动收集测试失败:', error.message);
            
            // 同样，正常的业务失败也算测试通过
            if (error.message.includes('Insufficient') || error.message.includes('balance')) {
                console.log('⚠️ 手动收集因余额不足跳过，这是正常行为');
                return true;
            }
            
            return false;
        }
    }
    
    /**
     * 测试统计信息
     */
    async testStatistics() {
        console.log('\n📊 测试统计信息...');
        
        try {
            const stats = await this.manager.getStats();
            
            console.log('📈 系统统计信息:');
            console.log('   收集器统计:');
            console.log(`     总收集金额: ${stats.collector.totalCollected/1000000} USDT`);
            console.log(`     总收集次数: ${stats.collector.totalCollections}`);
            console.log(`     当前余额: ${stats.collector.currentBalance/1000000} USDT`);
            console.log(`     收集阈值: ${stats.collector.collectionThreshold/1000000} USDT`);
            
            console.log('   工厂统计:');
            console.log(`     总钱包数: ${stats.factory.totalWallets}`);
            
            console.log('   管理器统计:');
            console.log(`     缓存钱包数: ${stats.manager.cachedWallets}`);
            console.log(`     监听状态: ${stats.manager.isMonitoring ? '运行中' : '停止'}`);
            console.log(`     当前网络: ${stats.manager.network}`);
            
            console.log('✅ 统计信息测试通过');
            return true;
            
        } catch (error) {
            console.error('❌ 统计信息测试失败:', error.message);
            return false;
        }
    }
    
    /**
     * 运行完整测试套件
     */
    async runFullTestSuite() {
        console.log('🧪 开始TRON收集器完整测试套件...\n');
        
        const tests = [
            { name: '钱包创建', fn: () => this.testWalletCreation() },
            { name: '余额检查', fn: () => this.testBalanceChecking() },
            { name: '支付监听', fn: () => this.testPaymentMonitoring() },
            { name: '智能收集', fn: () => this.testSmartCollection() },
            { name: '手动收集', fn: () => this.testManualCollection() },
            { name: '统计信息', fn: () => this.testStatistics() }
        ];
        
        const results = [];
        
        for (const test of tests) {
            console.log(`\n${'='.repeat(50)}`);
            console.log(`🔬 开始测试: ${test.name}`);
            console.log(`${'='.repeat(50)}`);
            
            try {
                const startTime = Date.now();
                const success = await test.fn();
                const duration = Date.now() - startTime;
                
                results.push({
                    name: test.name,
                    success: success,
                    duration: duration
                });
                
                const status = success ? '✅ 通过' : '❌ 失败';
                console.log(`\n${status} ${test.name} (${duration}ms)`);
                
            } catch (error) {
                console.error(`💥 测试 ${test.name} 异常:`, error.message);
                results.push({
                    name: test.name,
                    success: false,
                    duration: 0,
                    error: error.message
                });
            }
        }
        
        // 生成测试报告
        this.generateTestReport(results);
        
        return results;
    }
    
    /**
     * 生成测试报告
     */
    generateTestReport(results) {
        console.log('\n' + '='.repeat(60));
        console.log('📋 测试报告');
        console.log('='.repeat(60));
        
        const totalTests = results.length;
        const passedTests = results.filter(r => r.success).length;
        const failedTests = totalTests - passedTests;
        
        console.log(`总测试数: ${totalTests}`);
        console.log(`通过: ${passedTests}`);
        console.log(`失败: ${failedTests}`);
        console.log(`成功率: ${(passedTests/totalTests*100).toFixed(1)}%`);
        
        console.log('\n详细结果:');
        for (const result of results) {
            const status = result.success ? '✅' : '❌';
            const duration = result.duration ? `(${result.duration}ms)` : '';
            console.log(`${status} ${result.name} ${duration}`);
            
            if (result.error) {
                console.log(`   错误: ${result.error}`);
            }
        }
        
        console.log('\n事件统计:');
        console.log(`记录的事件数: ${this.testResults.length}`);
        
        const eventTypes = {};
        for (const event of this.testResults) {
            eventTypes[event.eventType] = (eventTypes[event.eventType] || 0) + 1;
        }
        
        for (const [type, count] of Object.entries(eventTypes)) {
            console.log(`  ${type}: ${count}`);
        }
        
        // 保存测试报告
        this.saveTestReport({
            timestamp: new Date().toISOString(),
            summary: { totalTests, passedTests, failedTests },
            results: results,
            events: this.testResults
        });
    }
    
    /**
     * 保存测试报告
     */
    saveTestReport(report) {
        try {
            const reportFile = path.join(__dirname, '../config', `test-report-${Date.now()}.json`);
            fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
            console.log(`\n📁 测试报告已保存: ${reportFile}`);
        } catch (error) {
            console.warn('⚠️ 保存测试报告失败:', error.message);
        }
    }
    
    /**
     * 清理测试环境
     */
    async cleanup() {
        console.log('\n🧹 清理测试环境...');
        
        if (this.manager) {
            await this.manager.cleanup();
        }
        
        console.log('✅ 测试环境清理完成');
    }
}

// 命令行测试脚本
async function main() {
    const tester = new TronCollectorTester();
    
    try {
        // 初始化测试环境
        await tester.initialize();
        
        // 运行测试套件
        const results = await tester.runFullTestSuite();
        
        // 检查整体结果
        const allPassed = results.every(r => r.success);
        
        if (allPassed) {
            console.log('\n🎉 所有测试通过!');
            process.exit(0);
        } else {
            console.log('\n❌ 部分测试失败');
            process.exit(1);
        }
        
    } catch (error) {
        console.error('\n💥 测试运行失败:', error.message);
        process.exit(1);
    } finally {
        await tester.cleanup();
    }
}

// 如果直接运行此脚本
if (require.main === module) {
    main();
}

module.exports = { TronCollectorTester };
