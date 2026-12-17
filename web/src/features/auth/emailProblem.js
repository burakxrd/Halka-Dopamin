// E-posta alaninin altinda cikacak yazi; alan gecerliyse bos. Bicimi tarayicinin kendi kurali denetler
export const emailProblem = (input) => (input.validity.valueMissing ? 'E-postanı yaz.' : input.validity.valid ? '' : 'Geçerli bir e-posta yaz.');
