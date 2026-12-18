/**
 * Dominio de SaldoDisponible: reglas puras TS.
 *
 * Sin dependencias de UI ni de storage (diseño hexagonal). El dominio no
 * conoce identidad: no hay user_id, auth ni membership aquí (eso vive en la
 * capa de adapters/infraestructura).
 */

/**
 * Función trivial de verificación del scaffold (HU-01): ambas apps importan
 * esta función desde el mismo paquete de dominio, sin duplicar lógica de
 * negocio por plataforma. Se eliminará cuando el dominio real exista.
 */
export function saludoDesdeDominio(): string {
  return "Hola desde el dominio";
}