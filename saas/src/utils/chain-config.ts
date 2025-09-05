/**
 * SLIP44标准链配置工具类
 * 统一管理所有区块链网络的配置信息
 */
import { ChainId } from '../types';

export interface ChainConfig {
  chainId: string;          // SLIP44标准ID
  name: string;             // 链名称
  slip44: number;           // SLIP44数字标识
  evmChainId: number | undefined; // EVM链ID (如果是EVM兼容链)
  type: 'EVM' | 'TRON' | 'Bitcoin'; // 链类型
  nativeCurrency: string;   // 原生货币
  rpcUrl: string;           // RPC节点地址
  explorerUrl: string;      // 区块浏览器地址
  addressFormat: RegExp;    // 地址格式验证正则
  isTestnet: boolean;       // 是否为测试网
}

export class ChainConfigManager {
  private static configs: Map<string, ChainConfig> = new Map();

  static {
    this.initializeConfigs();
  }

  /**
   * 初始化所有链配置
   */
  private static initializeConfigs() {
    // 比特币主网 (SLIP44: 0)
    this.configs.set(ChainId.BITCOIN, {
      chainId: ChainId.BITCOIN,
      name: 'Bitcoin Mainnet',
      slip44: 0,
      evmChainId: undefined,
      type: 'Bitcoin',
      nativeCurrency: 'BTC',
      rpcUrl: process.env.BITCOIN_RPC_URL || 'https://blockstream.info/api',
      explorerUrl: 'https://blockstream.info',
      addressFormat: /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$|^bc1[a-z0-9]{39,59}$/,
      isTestnet: false
    });

    // 以太坊主网 (SLIP44: 60)
    this.configs.set(ChainId.ETHEREUM, {
      chainId: ChainId.ETHEREUM,
      name: 'Ethereum Mainnet',
      slip44: 60,
      evmChainId: 1,
      type: 'EVM',
      nativeCurrency: 'ETH',
      rpcUrl: process.env.ETH_RPC_URL || 'https://eth-mainnet.g.alchemy.com/v2/your-api-key',
      explorerUrl: 'https://etherscan.io',
      addressFormat: /^0x[a-fA-F0-9]{40}$/,
      isTestnet: false
    });

    // TRON主网 (SLIP44: 195)
    this.configs.set(ChainId.TRON, {
      chainId: ChainId.TRON,
      name: 'TRON Mainnet',
      slip44: 195,
      evmChainId: undefined,
      type: 'TRON',
      nativeCurrency: 'TRX',
      rpcUrl: process.env.TRON_RPC_URL || 'https://api.trongrid.io',
      explorerUrl: 'https://tronscan.org',
      addressFormat: /^T[A-Za-z0-9]{33}$/,
      isTestnet: false
    });

    // Optimism (SLIP44: 614)
    this.configs.set(ChainId.OPTIMISM, {
      chainId: ChainId.OPTIMISM,
      name: 'Optimism Mainnet',
      slip44: 614,
      evmChainId: 10,
      type: 'EVM',
      nativeCurrency: 'ETH',
      rpcUrl: process.env.OPTIMISM_RPC_URL || 'https://mainnet.optimism.io',
      explorerUrl: 'https://optimistic.etherscan.io',
      addressFormat: /^0x[a-fA-F0-9]{40}$/,
      isTestnet: false
    });

    // BSC主网 (SLIP44: 714)
    this.configs.set(ChainId.BSC, {
      chainId: ChainId.BSC,
      name: 'BSC Mainnet',
      slip44: 714,
      evmChainId: 56,
      type: 'EVM',
      nativeCurrency: 'BNB',
      rpcUrl: process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org',
      explorerUrl: 'https://bscscan.com',
      addressFormat: /^0x[a-fA-F0-9]{40}$/,
      isTestnet: false
    });

    // Polygon主网 (SLIP44: 966)
    this.configs.set(ChainId.POLYGON, {
      chainId: ChainId.POLYGON,
      name: 'Polygon Mainnet',
      slip44: 966,
      evmChainId: 137,
      type: 'EVM',
      nativeCurrency: 'MATIC',
      rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
      explorerUrl: 'https://polygonscan.com',
      addressFormat: /^0x[a-fA-F0-9]{40}$/,
      isTestnet: false
    });

    // Avalanche C-Chain (SLIP44: 9005)
    this.configs.set(ChainId.AVALANCHE, {
      chainId: ChainId.AVALANCHE,
      name: 'Avalanche C-Chain',
      slip44: 9005,
      evmChainId: 43114,
      type: 'EVM',
      nativeCurrency: 'AVAX',
      rpcUrl: process.env.AVALANCHE_RPC_URL || 'https://api.avax.network/ext/bc/C/rpc',
      explorerUrl: 'https://snowtrace.io',
      addressFormat: /^0x[a-fA-F0-9]{40}$/,
      isTestnet: false
    });

    // Arbitrum One (SLIP44: 9001)
    this.configs.set(ChainId.ARBITRUM, {
      chainId: ChainId.ARBITRUM,
      name: 'Arbitrum One',
      slip44: 9001,
      evmChainId: 42161,
      type: 'EVM',
      nativeCurrency: 'ETH',
      rpcUrl: process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
      explorerUrl: 'https://arbiscan.io',
      addressFormat: /^0x[a-fA-F0-9]{40}$/,
      isTestnet: false
    });

    // 测试网配置
    this.configs.set('60-testnet', {
      chainId: '60-testnet',
      name: 'Goerli Testnet',
      slip44: 60,
      evmChainId: 5,
      type: 'EVM',
      nativeCurrency: 'GoerliETH',
      rpcUrl: process.env.GOERLI_RPC_URL || 'https://goerli.infura.io/v3/your-api-key',
      explorerUrl: 'https://goerli.etherscan.io',
      addressFormat: /^0x[a-fA-F0-9]{40}$/,
      isTestnet: true
    });
  }

  /**
   * 获取链配置
   */
  static getChainConfig(chainId: string): ChainConfig | undefined {
    return this.configs.get(chainId);
  }

  /**
   * 获取所有链配置
   */
  static getAllChainConfigs(): Map<string, ChainConfig> {
    return new Map(this.configs);
  }

  /**
   * 获取EVM兼容链列表
   */
  static getEvmChains(): ChainConfig[] {
    return Array.from(this.configs.values()).filter(config => config.type === 'EVM');
  }

  /**
   * 获取主网链列表
   */
  static getMainnetChains(): ChainConfig[] {
    return Array.from(this.configs.values()).filter(config => !config.isTestnet);
  }

  /**
   * 获取测试网链列表
   */
  static getTestnetChains(): ChainConfig[] {
    return Array.from(this.configs.values()).filter(config => config.isTestnet);
  }

  /**
   * 验证地址格式
   */
  static validateAddress(address: string, chainId: string): boolean {
    const config = this.getChainConfig(chainId);
    if (!config) {
      return false;
    }
    return config.addressFormat.test(address);
  }

  /**
   * 获取链名称
   */
  static getChainName(chainId: string): string {
    const config = this.getChainConfig(chainId);
    return config?.name || 'Unknown Chain';
  }

  /**
   * 获取原生货币符号
   */
  static getNativeCurrency(chainId: string): string {
    const config = this.getChainConfig(chainId);
    return config?.nativeCurrency || 'UNKNOWN';
  }

  /**
   * 获取区块浏览器URL
   */
  static getExplorerUrl(chainId: string): string {
    const config = this.getChainConfig(chainId);
    return config?.explorerUrl || '';
  }

  /**
   * 检查是否为EVM兼容链
   */
  static isEvmChain(chainId: string): boolean {
    const config = this.getChainConfig(chainId);
    return config?.type === 'EVM';
  }

  /**
   * 获取EVM链ID
   */
  static getEvmChainId(chainId: string): number | undefined {
    const config = this.getChainConfig(chainId);
    return config?.evmChainId;
  }

  /**
   * 根据EVM链ID获取SLIP44链ID
   */
  static getSlip44ChainIdByEvmChainId(evmChainId: number): string | undefined {
    for (const [chainId, config] of this.configs) {
      if (config.evmChainId === evmChainId) {
        return chainId;
      }
    }
    return undefined;
  }

  /**
   * 检查链是否支持
   */
  static isChainSupported(chainId: string): boolean {
    return this.configs.has(chainId);
  }

  /**
   * 获取链统计信息
   */
  static getChainStats(): {
    totalChains: number;
    evmChains: number;
    mainnetChains: number;
    testnetChains: number;
    supportedTypes: string[];
  } {
    const allConfigs = Array.from(this.configs.values());
    const types = new Set(allConfigs.map(config => config.type));

    return {
      totalChains: allConfigs.length,
      evmChains: allConfigs.filter(c => c.type === 'EVM').length,
      mainnetChains: allConfigs.filter(c => !c.isTestnet).length,
      testnetChains: allConfigs.filter(c => c.isTestnet).length,
      supportedTypes: Array.from(types)
    };
  }
}

// 导出常用的工具函数
export const chainUtils = {
  validateAddress: ChainConfigManager.validateAddress.bind(ChainConfigManager),
  getChainName: ChainConfigManager.getChainName.bind(ChainConfigManager),
  getNativeCurrency: ChainConfigManager.getNativeCurrency.bind(ChainConfigManager),
  isEvmChain: ChainConfigManager.isEvmChain.bind(ChainConfigManager),
  getEvmChainId: ChainConfigManager.getEvmChainId.bind(ChainConfigManager),
  isChainSupported: ChainConfigManager.isChainSupported.bind(ChainConfigManager),
};

export default ChainConfigManager;
