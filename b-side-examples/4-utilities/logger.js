/**
 * 日志工具类
 * 提供统一的日志记录功能，支持多种输出格式和级别
 */
const fs = require('fs');
const path = require('path');
const colors = require('colors');

class Logger {
  constructor(name = 'App', options = {}) {
    this.name = name;
    this.options = {
      level: options.level || process.env.LOG_LEVEL || 'info',
      format: options.format || 'text', // text, json
      file: options.file || null,
      console: options.console !== false,
      timestamp: options.timestamp !== false,
      colors: options.colors !== false,
      maxFileSize: options.maxFileSize || 10 * 1024 * 1024, // 10MB
      maxFiles: options.maxFiles || 5,
      ...options
    };

    // 日志级别映射
    this.levels = {
      error: 0,
      warn: 1,
      info: 2,
      debug: 3,
      trace: 4
    };

    // 当前日志级别
    this.currentLevel = this.levels[this.options.level] || this.levels.info;

    // 确保日志目录存在
    if (this.options.file) {
      this.ensureLogDirectory();
    }
  }

  /**
   * 确保日志目录存在
   */
  ensureLogDirectory() {
    const logDir = path.dirname(this.options.file);
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
  }

  /**
   * 检查是否应该记录此级别的日志
   */
  shouldLog(level) {
    return this.levels[level] <= this.currentLevel;
  }

  /**
   * 格式化日志消息
   */
  formatMessage(level, message, meta = {}) {
    const timestamp = new Date().toISOString();
    
    if (this.options.format === 'json') {
      return JSON.stringify({
        timestamp,
        level: level.toUpperCase(),
        name: this.name,
        message,
        ...meta
      });
    } else {
      const timestampStr = this.options.timestamp ? `[${timestamp}] ` : '';
      const nameStr = `[${this.name}] `;
      const levelStr = `[${level.toUpperCase()}] `;
      
      let formattedMessage = `${timestampStr}${nameStr}${levelStr}${message}`;
      
      // 添加元数据
      if (Object.keys(meta).length > 0) {
        formattedMessage += ` ${JSON.stringify(meta)}`;
      }
      
      return formattedMessage;
    }
  }

  /**
   * 为控制台输出添加颜色
   */
  colorizeMessage(level, message) {
    if (!this.options.colors) {
      return message;
    }

    switch (level) {
      case 'error':
        return colors.red(message);
      case 'warn':
        return colors.yellow(message);
      case 'info':
        return colors.blue(message);
      case 'debug':
        return colors.gray(message);
      case 'trace':
        return colors.magenta(message);
      default:
        return message;
    }
  }

  /**
   * 写入日志文件
   */
  writeToFile(message) {
    if (!this.options.file) return;

    try {
      // 检查文件大小，如果超过限制则轮转
      if (fs.existsSync(this.options.file)) {
        const stats = fs.statSync(this.options.file);
        if (stats.size > this.options.maxFileSize) {
          this.rotateLogFile();
        }
      }

      // 写入日志
      fs.appendFileSync(this.options.file, message + '\n');
    } catch (error) {
      console.error(`日志写入失败: ${error.message}`);
    }
  }

  /**
   * 轮转日志文件
   */
  rotateLogFile() {
    try {
      const logDir = path.dirname(this.options.file);
      const logName = path.basename(this.options.file, path.extname(this.options.file));
      const logExt = path.extname(this.options.file);

      // 移动现有文件
      for (let i = this.options.maxFiles - 1; i > 0; i--) {
        const oldFile = path.join(logDir, `${logName}.${i}${logExt}`);
        const newFile = path.join(logDir, `${logName}.${i + 1}${logExt}`);
        
        if (fs.existsSync(oldFile)) {
          if (i === this.options.maxFiles - 1) {
            fs.unlinkSync(oldFile); // 删除最老的文件
          } else {
            fs.renameSync(oldFile, newFile);
          }
        }
      }

      // 移动当前文件
      const firstRotatedFile = path.join(logDir, `${logName}.1${logExt}`);
      if (fs.existsSync(this.options.file)) {
        fs.renameSync(this.options.file, firstRotatedFile);
      }
    } catch (error) {
      console.error(`日志轮转失败: ${error.message}`);
    }
  }

  /**
   * 通用日志方法
   */
  log(level, message, meta = {}) {
    if (!this.shouldLog(level)) return;

    const formattedMessage = this.formatMessage(level, message, meta);
    
    // 控制台输出
    if (this.options.console) {
      const colorizedMessage = this.colorizeMessage(level, formattedMessage);
      console.log(colorizedMessage);
    }
    
    // 文件输出
    this.writeToFile(formattedMessage);
  }

  /**
   * 错误日志
   */
  error(message, meta = {}) {
    this.log('error', message, meta);
  }

  /**
   * 警告日志
   */
  warn(message, meta = {}) {
    this.log('warn', message, meta);
  }

  /**
   * 信息日志
   */
  info(message, meta = {}) {
    this.log('info', message, meta);
  }

  /**
   * 调试日志
   */
  debug(message, meta = {}) {
    this.log('debug', message, meta);
  }

  /**
   * 跟踪日志
   */
  trace(message, meta = {}) {
    this.log('trace', message, meta);
  }

  /**
   * 成功日志（info级别，绿色显示）
   */
  success(message, meta = {}) {
    const formattedMessage = this.formatMessage('info', message, meta);
    
    if (this.options.console) {
      const colorizedMessage = this.options.colors ? colors.green(formattedMessage) : formattedMessage;
      console.log(colorizedMessage);
    }
    
    this.writeToFile(formattedMessage);
  }

  /**
   * 记录HTTP请求
   */
  request(method, url, status, duration, meta = {}) {
    const message = `${method} ${url} ${status} ${duration}ms`;
    this.info(message, { type: 'request', method, url, status, duration, ...meta });
  }

  /**
   * 记录性能指标
   */
  performance(operation, duration, meta = {}) {
    const message = `Performance: ${operation} took ${duration}ms`;
    this.debug(message, { type: 'performance', operation, duration, ...meta });
  }

  /**
   * 记录业务事件
   */
  business(event, data = {}) {
    const message = `Business Event: ${event}`;
    this.info(message, { type: 'business', event, ...data });
  }

  /**
   * 记录安全事件
   */
  security(event, data = {}) {
    const message = `Security Event: ${event}`;
    this.warn(message, { type: 'security', event, ...data });
  }

  /**
   * 开始计时
   */
  time(label) {
    this._timers = this._timers || {};
    this._timers[label] = Date.now();
  }

  /**
   * 结束计时并记录
   */
  timeEnd(label, level = 'debug') {
    if (!this._timers || !this._timers[label]) {
      this.warn(`Timer '${label}' does not exist`);
      return;
    }

    const duration = Date.now() - this._timers[label];
    delete this._timers[label];
    
    this.log(level, `Timer '${label}': ${duration}ms`);
    return duration;
  }

  /**
   * 记录异常
   */
  exception(error, context = {}) {
    const message = `Exception: ${error.message}`;
    const meta = {
      type: 'exception',
      name: error.name,
      stack: error.stack,
      ...context
    };
    
    this.error(message, meta);
  }

  /**
   * 创建子日志器
   */
  child(name, options = {}) {
    const childName = `${this.name}:${name}`;
    const childOptions = { ...this.options, ...options };
    return new Logger(childName, childOptions);
  }

  /**
   * 设置日志级别
   */
  setLevel(level) {
    if (this.levels[level] !== undefined) {
      this.options.level = level;
      this.currentLevel = this.levels[level];
    } else {
      this.warn(`Invalid log level: ${level}`);
    }
  }

  /**
   * 获取当前日志级别
   */
  getLevel() {
    return this.options.level;
  }

  /**
   * 启用/禁用控制台输出
   */
  setConsole(enabled) {
    this.options.console = enabled;
  }

  /**
   * 设置日志文件
   */
  setFile(filePath) {
    this.options.file = filePath;
    if (filePath) {
      this.ensureLogDirectory();
    }
  }

  /**
   * 清空日志文件
   */
  clearFile() {
    if (this.options.file && fs.existsSync(this.options.file)) {
      try {
        fs.writeFileSync(this.options.file, '');
        this.info('Log file cleared');
      } catch (error) {
        this.error(`Failed to clear log file: ${error.message}`);
      }
    }
  }

  /**
   * 获取日志统计
   */
  getStats() {
    const stats = {
      name: this.name,
      level: this.options.level,
      file: this.options.file,
      console: this.options.console
    };

    if (this.options.file && fs.existsSync(this.options.file)) {
      try {
        const fileStats = fs.statSync(this.options.file);
        stats.fileSize = fileStats.size;
        stats.fileModified = fileStats.mtime;
      } catch (error) {
        stats.fileError = error.message;
      }
    }

    return stats;
  }

  /**
   * 导出日志配置
   */
  exportConfig() {
    return {
      name: this.name,
      options: { ...this.options }
    };
  }

  /**
   * 从配置导入
   */
  importConfig(config) {
    this.name = config.name || this.name;
    this.options = { ...this.options, ...config.options };
    this.currentLevel = this.levels[this.options.level] || this.levels.info;
    
    if (this.options.file) {
      this.ensureLogDirectory();
    }
  }

  /**
   * 销毁日志器
   */
  destroy() {
    this._timers = null;
    this.info(`Logger '${this.name}' destroyed`);
  }
}

/**
 * 创建默认日志器实例
 */
const defaultLogger = new Logger('Default');

/**
 * 静态方法，用于快速创建日志器
 */
Logger.create = (name, options) => new Logger(name, options);

/**
 * 获取默认日志器
 */
Logger.getDefault = () => defaultLogger;

module.exports = { Logger };
