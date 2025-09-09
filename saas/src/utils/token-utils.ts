/**
 * 代币工具函数
 * 统一处理代币配置和金额转换
 */
import config, { TokenConfig } from '../config';
import { createLogger } from './logger';

const logger = createLogger('TokenUtils');

/**
 * 根据链ID获取代币配置映射
 */
function getTokenConfigMap(chainId: string): Record<string, TokenConfig> {
  switch (chainId) {
    case '97': // BSC测试网
      return config.tokens.bscTestnet;
    case '56': // BSC主网
      return config.tokens.bscMainnet;
    case '1':  // 以太坊主网
      return config.tokens.ethereum;
    case '195': // TRON
      return config.tokens.tron;
    default:
      logger.warn('未支持的链ID:', { chainId });
      return {};
  }
}

/**
 * 获取代币配置
 */
export function getTokenConfig(tokenAddress: string, chainId: string): TokenConfig | null {
  const tokenMap = getTokenConfigMap(chainId);
  const normalizedAddress = tokenAddress.toLowerCase();
  return tokenMap[normalizedAddress] || null;
}

/**
 * 获取代币符号
 */
export function getTokenSymbol(tokenAddress: string, chainId: string = '97'): string {
  const config = getTokenConfig(tokenAddress, chainId);
  return config?.symbol || 'UNKNOWN';
}

/**
 * 获取代币实际小数位数
 */
export function getTokenDecimals(tokenAddress: string, chainId: string = '97'): number {
  const config = getTokenConfig(tokenAddress, chainId);
  return config?.decimals || 18;
}

/**
 * 将代币金额统一转换为wei值 (18位小数)
 * 
 * 转换规则：
 * - 如果代币是18位小数（如BSC测试网USDT、BNB、ETH），直接返回
 * - 如果代币是6位小数（如以太坊USDT、TRON USDT），乘以10^12转换为18位
 * - 统一输出18位小数的wei值，方便企业处理
 */
export function normalizeToWei(amount: string, tokenAddress: string, chainId: string = '97'): string {
  try {
    const actualDecimals = getTokenDecimals(tokenAddress, chainId);
    
    // 如果已经是18位小数，直接返回
    if (actualDecimals === 18) {
      return amount;
    }
    
    // 转换为18位小数的wei值
    const bigAmount = BigInt(amount);
    if (actualDecimals < 18) {
      // 小数位不足，需要补齐到18位
      // 例如：USDT 6位 → 18位，需要乘以 10^(18-6) = 10^12
      const multiplier = BigInt(10 ** (18 - actualDecimals));
      const weiAmount = bigAmount * multiplier;
      
      logger.debug('金额标准化:', {
        tokenAddress,
        chainId,
        actualDecimals,
        originalAmount: amount,
        weiAmount: weiAmount.toString(),
        multiplier: multiplier.toString()
      });
      
      return weiAmount.toString();
    } else {
      // 小数位过多，需要缩减到18位 (理论情况，目前没有>18位的代币)
      const divisor = BigInt(10 ** (actualDecimals - 18));
      return (bigAmount / divisor).toString();
    }
  } catch (error) {
    logger.error('金额标准化失败:', { amount, tokenAddress, chainId, error });
    return amount; // 失败时返回原值
  }
}

/**
 * 将wei值转换为可读格式 (总是按18位小数处理)
 */
export function formatWeiAmount(weiAmount: string): string {
  try {
    const bigAmount = BigInt(weiAmount);
    const divisor = BigInt(10 ** 18);
    const integerPart = bigAmount / divisor;
    const fractionalPart = bigAmount % divisor;
    
    if (fractionalPart === 0n) {
      return integerPart.toString();
    }
    
    const fractionalStr = fractionalPart.toString().padStart(18, '0');
    const trimmedFractional = fractionalStr.replace(/0+$/, '');
    
    return trimmedFractional ? `${integerPart}.${trimmedFractional}` : integerPart.toString();
  } catch (error) {
    logger.error('wei金额格式化失败:', { weiAmount, error });
    return weiAmount;
  }
}

/**
 * 验证代币地址是否支持
 */
export function isTokenSupported(tokenAddress: string, chainId: string): boolean {
  return getTokenConfig(tokenAddress, chainId) !== null;
}

/**
 * 获取链上支持的所有代币
 */
export function getSupportedTokens(chainId: string): TokenConfig[] {
  const tokenMap = getTokenConfigMap(chainId);
  return Object.values(tokenMap);
}

