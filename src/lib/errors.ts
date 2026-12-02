const MESSAGES: [RegExp, string][] = [
  [/Invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/Email not confirmed/i, 'Confirme seu e-mail antes de entrar. Procure o link na caixa de entrada e também no Spam.'],
  [/User already registered/i, 'Este e-mail já está cadastrado.'],
  [/Password should be at least/i, 'A senha deve ter pelo menos 6 caracteres.'],
  [/rate limit|too many requests/i, 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'],
  [/Failed to fetch|NetworkError/i, 'Não foi possível conectar ao servidor. Verifique sua internet.'],
  [/JWT expired/i, 'Sua sessão expirou. Entre novamente.'],
  [/row-level security|permission denied/i, 'Você não tem permissão para esta ação.'],
  [/Payload too large|exceeded the maximum allowed size/i, 'Arquivo muito grande.'],
];

export function getErrorMessage(error: unknown): string {
  let message = '';
  if (error instanceof Error) message = error.message;
  else if (typeof error === 'object' && error !== null && 'message' in error)
    message = String((error as { message: unknown }).message);
  else if (typeof error === 'string') message = error;

  for (const [pattern, text] of MESSAGES) {
    if (pattern.test(message)) return text;
  }
  return message || 'Ocorreu um erro inesperado. Tente novamente.';
}
