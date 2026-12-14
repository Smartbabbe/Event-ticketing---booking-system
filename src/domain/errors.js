// "export" lets other files import this class.
// "extends Error" means DomainError is a special kind of normal JavaScript error.
export class DomainError extends Error {
  // The constructor runs when you write: new DomainError('SOLD_OUT', 'message')
  constructor(code, message) {
    // super() calls the parent Error constructor, which stores the message.
    super(message);
    // The name shows up when the error is printed.
    this.name = 'DomainError';
    // The machine-readable code ('SOLD_OUT', 'VALIDATION', ...).
    // Code can check err.code, which is safer than reading the message text.
    this.code = code;
  }
}