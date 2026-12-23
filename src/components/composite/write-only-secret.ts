/** 仅当用户输入非空白新密钥时才向写接口提交 secret 字段，确保留空保持原密文不变。 */
export function shouldSendSecret(value: string): boolean {
  return value.trim().length > 0;
}
