/**
 * 状态管理器
 * 用于在不同示例之间共享企业凭证和配置信息
 */
const fs = require('fs');
const path = require('path');
const { Logger } = require('./logger');

class StateManager {
  constructor() {
    this.logger = new Logger('StateManager');
    this.stateFile = path.join(__dirname, '../.enterprise-state.json');
  }

  /**
   * 保存企业状态
   */
  saveEnterpriseState(enterpriseData) {
    try {
      const state = {
        enterpriseId: enterpriseData.enterpriseId,
        apiKey: enterpriseData.apiKey,
        apiSecret: enterpriseData.apiSecret,
        publicKey: enterpriseData.publicKey,
        privateKey: enterpriseData.privateKey,
        webhookUrl: enterpriseData.webhookUrl,
        status: enterpriseData.status,
        createdAt: enterpriseData.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      fs.writeFileSync(this.stateFile, JSON.stringify(state, null, 2));
      this.logger.info(`💾 企业状态已保存: ${enterpriseData.enterpriseId}`);
      
      return state;
    } catch (error) {
      this.logger.error(`❌ 保存企业状态失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 加载企业状态
   */
  loadEnterpriseState() {
    try {
      if (!fs.existsSync(this.stateFile)) {
        this.logger.warn('⚠️  企业状态文件不存在');
        return null;
      }

      const stateData = fs.readFileSync(this.stateFile, 'utf8');
      const state = JSON.parse(stateData);
      
      this.logger.info(`📖 企业状态已加载: ${state.enterpriseId}`);
      return state;
    } catch (error) {
      this.logger.error(`❌ 加载企业状态失败: ${error.message}`);
      return null;
    }
  }

  /**
   * 更新企业状态
   */
  updateEnterpriseState(updates) {
    try {
      const currentState = this.loadEnterpriseState();
      if (!currentState) {
        throw new Error('企业状态文件不存在，无法更新');
      }

      const updatedState = {
        ...currentState,
        ...updates,
        updatedAt: new Date().toISOString()
      };

      fs.writeFileSync(this.stateFile, JSON.stringify(updatedState, null, 2));
      this.logger.info(`🔄 企业状态已更新: ${updatedState.enterpriseId}`);
      
      return updatedState;
    } catch (error) {
      this.logger.error(`❌ 更新企业状态失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 检查企业状态是否存在且有效
   */
  hasValidEnterpriseState() {
    const state = this.loadEnterpriseState();
    if (!state) return false;

    // 检查必要字段
    const requiredFields = ['enterpriseId', 'apiKey', 'apiSecret'];
    const isValid = requiredFields.every(field => state[field]);
    
    if (!isValid) {
      this.logger.warn('⚠️  企业状态不完整，缺少必要字段');
      return false;
    }

    // 检查状态是否过期（24小时）
    const updatedAt = new Date(state.updatedAt);
    const now = new Date();
    const hoursDiff = (now - updatedAt) / (1000 * 60 * 60);
    
    if (hoursDiff > 24) {
      this.logger.warn('⚠️  企业状态已过期（超过24小时）');
      return false;
    }

    return true;
  }

  /**
   * 清除企业状态
   */
  clearEnterpriseState() {
    try {
      if (fs.existsSync(this.stateFile)) {
        fs.unlinkSync(this.stateFile);
        this.logger.info('🗑️  企业状态已清除');
      }
    } catch (error) {
      this.logger.error(`❌ 清除企业状态失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 获取企业凭证信息
   */
  getEnterpriseCredentials() {
    const state = this.loadEnterpriseState();
    if (!state) return null;

    return {
      enterpriseId: state.enterpriseId,
      apiKey: state.apiKey,
      apiSecret: state.apiSecret,
      publicKey: state.publicKey,
      privateKey: state.privateKey
    };
  }

  /**
   * 显示企业状态摘要
   */
  showStateSummary() {
    const state = this.loadEnterpriseState();
    if (!state) {
      console.log('📋 企业状态: 未找到');
      return;
    }

    console.log('📋 企业状态摘要:');
    console.log(`  企业ID: ${state.enterpriseId}`);
    console.log(`  API Key: ${state.apiKey?.substring(0, 12)}...`);
    console.log(`  状态: ${state.status || '未知'}`);
    console.log(`  创建时间: ${new Date(state.createdAt).toLocaleString()}`);
    console.log(`  更新时间: ${new Date(state.updatedAt).toLocaleString()}`);
    console.log(`  Webhook: ${state.webhookUrl || '未配置'}`);
    console.log('');
  }

  /**
   * 从环境变量或状态文件获取最佳凭证
   */
  getBestCredentials() {
    // 优先使用状态文件中的凭证
    if (this.hasValidEnterpriseState()) {
      const state = this.loadEnterpriseState();
      this.logger.info('🎯 使用状态文件中的企业凭证');
      return {
        apiKey: state.apiKey,
        apiSecret: state.apiSecret,
        privateKey: state.privateKey,
        source: 'state'
      };
    }

    // 回退到环境变量
    const envCredentials = {
      apiKey: process.env.ENTERPRISE_API_KEY,
      apiSecret: process.env.ENTERPRISE_API_SECRET,
      privateKey: process.env.ENTERPRISE_PRIVATE_KEY
    };

    if (envCredentials.apiKey && envCredentials.apiSecret) {
      this.logger.info('🔧 使用环境变量中的企业凭证');
      return {
        ...envCredentials,
        source: 'env'
      };
    }

    this.logger.warn('⚠️  未找到有效的企业凭证');
    return null;
  }
}

module.exports = { StateManager };
