/**
 * 区块链相关辅助工具
 * 统一管理链信息、Token信息等
 */
import { ChainId, TokenId } from '../types';

export class ChainHelpers {
  /**
   * 获取链名称
   */
  static getChainName(chainId: ChainId): string {
    const names = {
      [ChainId.ETHEREUM]: 'Ethereum主网',
      [ChainId.BSC]: 'BSC主网',
      [ChainId.TRON]: 'TRON主网',
      [ChainId.BITCOIN]: 'Bitcoin主网',
      [ChainId.POLYGON]: 'Polygon主网',
      [ChainId.AVALANCHE]: 'Avalanche主网',
      [ChainId.ARBITRUM]: 'Arbitrum主网',
      [ChainId.OPTIMISM]: 'Optimism主网',
    };
    return names[chainId] || 'Unknown Chain';
  }

  /**
   * 获取地址类型
   */
  static getAddressType(chainId: ChainId): string {
    const types = {
      [ChainId.ETHEREUM]: 'EVM',
      [ChainId.BSC]: 'EVM',
      [ChainId.TRON]: 'TRON',
      [ChainId.BITCOIN]: 'Bitcoin',
      [ChainId.POLYGON]: 'EVM',
      [ChainId.AVALANCHE]: 'EVM',
      [ChainId.ARBITRUM]: 'EVM',
      [ChainId.OPTIMISM]: 'EVM',
    };
    return types[chainId] || 'Unknown';
  }

  /**
   * 获取Token符号
   */
  static getTokenSymbol(tokenId: TokenId): string {
    const symbols = {
      [TokenId.USDT]: 'USDT',
      [TokenId.USDC]: 'USDC',
      [TokenId.WETH]: 'WETH',
      [TokenId.WBTC]: 'wBTC',
    };
    return symbols[tokenId] || 'UNKNOWN';
  }

  /**
   * 获取支持的Token列表 (SLIP44标准)
   */
  static getSupportedTokens(chainId: ChainId) {
    const tokens = [
      {
        tokenId: TokenId.USDT,
        symbol: 'USDT',
        decimals: chainId === ChainId.TRON ? 6 : 6, // TRON和以太坊系都是6位
        contractAddress: ChainHelpers.getTokenContract(TokenId.USDT, chainId)
      },
      {
        tokenId: TokenId.USDC,
        symbol: 'USDC',
        decimals: 6, // USDC在所有链上都是6位
        contractAddress: ChainHelpers.getTokenContract(TokenId.USDC, chainId)
      }
    ];

    // EVM兼容链支持更多Token
    const evmChains = [ChainId.ETHEREUM, ChainId.BSC, ChainId.POLYGON, ChainId.ARBITRUM, ChainId.OPTIMISM];
    if (evmChains.includes(chainId)) {
      tokens.push({
        tokenId: TokenId.WETH,
        symbol: chainId === ChainId.BSC ? 'WBNB' : 
                chainId === ChainId.POLYGON ? 'WMATIC' :
                chainId === ChainId.ARBITRUM ? 'WETH' :
                chainId === ChainId.OPTIMISM ? 'WETH' : 'WETH',
        decimals: 18,
        contractAddress: ChainHelpers.getTokenContract(TokenId.WETH, chainId)
      });
    }

    return tokens;
  }

  /**
   * 获取Token合约地址 (SLIP44标准)
   */
  static getTokenContract(tokenId: TokenId, chainId: ChainId): string {
    const contracts: Record<string, Record<string, string>> = {
      [ChainId.ETHEREUM]: {
        [TokenId.USDT]: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
        [TokenId.USDC]: '0xA0b86a33E6441b8435b662f98137B0b665D2b5C2',
        [TokenId.WETH]: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      },
      [ChainId.BSC]: {
        [TokenId.USDT]: '0x55d398326f99059fF775485246999027B3197955',
        [TokenId.USDC]: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
        [TokenId.WETH]: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', // WBNB
      },
      [ChainId.POLYGON]: {
        [TokenId.USDT]: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
        [TokenId.USDC]: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
        [TokenId.WETH]: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
      },
      [ChainId.ARBITRUM]: {
        [TokenId.USDT]: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
        [TokenId.USDC]: '0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8',
        [TokenId.WETH]: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', // WETH
      },
      [ChainId.OPTIMISM]: {
        [TokenId.USDT]: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58',
        [TokenId.USDC]: '0x7F5c764cBc14f9669B88837ca1490cCa17c31607',
        [TokenId.WETH]: '0x4200000000000000000000000000000000000006', // WETH
      },
      [ChainId.TRON]: {
        [TokenId.USDT]: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
        [TokenId.USDC]: 'TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8',
      }
    };

    return contracts[chainId]?.[tokenId] || '';
  }

  /**
   * 生成模拟地址池地址
   */
  static generateMockPoolAddresses(chainId: ChainId) {
    switch (chainId) {
      case ChainId.ETHEREUM:
      case ChainId.BSC:
      case ChainId.POLYGON:
      case ChainId.ARBITRUM:
      case ChainId.OPTIMISM:
        return {
          depositPool: '0x1234567890123456789012345678901234567890',
          withdrawalPool: '0x9876543210987654321098765432109876543210'
        };
      case ChainId.TRON:
        return {
          depositPool: 'TDeposit123456789012345678901234',
          withdrawalPool: 'TWithdraw123456789012345678901234'
        };
      case ChainId.BITCOIN:
        return {
          depositPool: '1DepositAddress123456789012345',
          withdrawalPool: '1WithdrawAddress123456789012345'
        };
      default:
        return {
          depositPool: '0x1234567890123456789012345678901234567890',
          withdrawalPool: '0x9876543210987654321098765432109876543210'
        };
    }
  }

  /**
   * 验证地址格式 (SLIP44标准)
   */
  static validateAddress(address: string, chainId: ChainId): boolean {
    const evmChains = [ChainId.ETHEREUM, ChainId.BSC, ChainId.POLYGON, ChainId.ARBITRUM, ChainId.OPTIMISM];
    
    if (evmChains.includes(chainId)) {
      return /^0x[a-fA-F0-9]{40}$/.test(address);
    }
    
    switch (chainId) {
      case ChainId.TRON:
        return /^T[A-Za-z0-9]{33}$/.test(address);
      case ChainId.BITCOIN:
        return /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address) || /^bc1[a-z0-9]{39,59}$/.test(address);
      default:
        return false;
    }
  }

  /**
   * 计算提现手续费
   */
  static calculateWithdrawalFee(amount: string, tokenId: TokenId): string {
    // 简单的手续费计算：2.5%
    const feeRate = 0.025;
    const fee = BigInt(Math.floor(Number(amount) * feeRate));
    return fee.toString();
  }
}
