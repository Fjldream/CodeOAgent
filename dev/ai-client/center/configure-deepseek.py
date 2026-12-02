#!/usr/bin/python3 -I
# modified by jinlong.feng at 2026-12-02 智能客户端模型接入
import getpass
import http.client
import os
import re
import ssl
import subprocess
import sys
import tempfile
import time
import warnings
from pathlib import Path


MODEL = 'deepseek-v4-flash'
CONFIG = Path('/etc/kf-smart-client/model.env')
SERVICE = 'kf-smart-client.service'


def verify_key(key):
    if not re.fullmatch(r'[A-Za-z0-9._-]{1,512}', key):
        raise ValueError('输入为空或包含 DeepSeek API 密钥以外的字符。')
    connection = http.client.HTTPSConnection(
        'api.deepseek.com', timeout=10, context=ssl.create_default_context())
    try:
        connection.request('GET', '/v1/models', headers={'Authorization': 'Bearer ' + key})
        status = connection.getresponse().status
        if status != 200:
            raise ValueError('DeepSeek 凭据验证返回 HTTP {}，请核对密钥或服务状态。'.format(status))
    finally:
        connection.close()


def restart_and_check():
    subprocess.run(['systemctl', 'restart', SERVICE], check=True, timeout=45)
    for _ in range(20):
        connection = http.client.HTTPConnection('127.0.0.1', 43361, timeout=2)
        try:
            connection.request('GET', '/api/ai-client/projects')
            if connection.getresponse().status == 401:
                return
        except OSError:
            pass
        finally:
            connection.close()
        time.sleep(0.5)
    raise RuntimeError('智能客户端工程服务健康检查失败。')


def install_config(path, key, activate):
    # 只在最终路径不存在时安装。临时文件与目标文件都只能由当前用户读取。
    descriptor, temporary = tempfile.mkstemp(prefix='.model-', dir=str(path.parent))
    try:
        with os.fdopen(descriptor, 'w', encoding='ascii') as stream:
            stream.write('KF_AI_ENABLE_CHAT=true\nKF_MODEL_BASE_URL=https://api.deepseek.com/v1\n')
            stream.write('KF_MODEL_ID=' + MODEL + '\nKF_MODEL_API_KEY=' + key + '\n')
            stream.flush()
            os.fsync(stream.fileno())
        os.link(temporary, str(path))
        try:
            activate()
        except BaseException:
            if path.exists() and os.path.samefile(temporary, str(path)):
                path.unlink()
                activate()
            raise
    finally:
        os.unlink(temporary)


def main():
    if os.geteuid() != 0 or not sys.stdin.isatty():
        raise ValueError('请在 3.32 的管理员交互终端运行此命令。')
    if os.path.lexists(str(CONFIG)):
        raise FileExistsError('智能客户端已有模型配置，请直接核对已有配置。')
    with warnings.catch_warnings():
        warnings.simplefilter('error', getpass.GetPassWarning)
        try:
            key = getpass.getpass('输入供 KF 智能客户端使用的 DeepSeek API 密钥（不回显）：')
        except getpass.GetPassWarning:
            raise ValueError('当前终端无法隐藏输入，请使用交互式 SSH 终端。')
    verify_key(key)
    install_config(CONFIG, key, restart_and_check)
    print('智能客户端已启用 ' + MODEL + '，工程服务健康检查通过。')


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        sys.exit('已取消配置。')
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError,
            http.client.HTTPException) as problem:
        sys.exit(str(problem))
# end
