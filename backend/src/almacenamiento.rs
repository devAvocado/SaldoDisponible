use async_trait::async_trait;

use crate::errores::ErrorPeticion;
use crate::modelos::{
    Categoria, Cuenta, EnteroSeguro, IngresoRecurrente, LIMITE_ENTERO_SEGURO, Pool, Registro,
    ResultadoPush, Subcategoria, Tarjeta,
};

#[async_trait]
pub trait Almacenamiento: Send + Sync {
    async fn ultimo_cambio_en(&self, libro_id: &str, usuario_id: Option<&str>) -> Result<Option<i64>, ErrorPeticion>;

    async fn pull_registros(&self, libro_id: &str, desde_timestamp: i64, usuario_id: Option<&str>) -> Result<Vec<Registro>, ErrorPeticion>;

    async fn push_registros(&self, registros: &[Registro], usuario_id: Option<&str>) -> Result<Vec<ResultadoPush>, ErrorPeticion>;

    async fn guardar_registro(&self, registro: &Registro, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn eliminar_registro(&self, registro_id: &str, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn obtener_registros_por_libro(&self, libro_id: &str, usuario_id: Option<&str>) -> Result<Vec<Registro>, ErrorPeticion>;

    async fn guardar_cuenta(&self, cuenta: &Cuenta, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn obtener_cuentas_por_libro(&self, libro_id: &str, usuario_id: Option<&str>) -> Result<Vec<Cuenta>, ErrorPeticion>;

    async fn eliminar_cuenta(&self, cuenta_id: &str, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn guardar_ingreso_recurrente(&self, serie: &IngresoRecurrente, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn obtener_ingresos_recurrentes_por_libro(&self, libro_id: &str, usuario_id: Option<&str>) -> Result<Vec<IngresoRecurrente>, ErrorPeticion>;

    async fn eliminar_ingreso_recurrente(&self, serie_id: &str, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn guardar_categoria(&self, categoria: &Categoria, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn obtener_categorias_por_libro(&self, libro_id: &str, usuario_id: Option<&str>) -> Result<Vec<Categoria>, ErrorPeticion>;

    async fn eliminar_categoria(&self, categoria_id: &str, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn guardar_subcategoria(&self, subcategoria: &Subcategoria, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn obtener_subcategorias_por_libro(&self, libro_id: &str, usuario_id: Option<&str>) -> Result<Vec<Subcategoria>, ErrorPeticion>;

    async fn eliminar_subcategoria(&self, subcategoria_id: &str, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn guardar_tarjeta(&self, tarjeta: &Tarjeta, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn obtener_tarjetas_por_libro(&self, libro_id: &str, usuario_id: Option<&str>) -> Result<Vec<Tarjeta>, ErrorPeticion>;

    async fn eliminar_tarjeta(&self, tarjeta_id: &str, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn guardar_pool(&self, pool: &Pool, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;

    async fn obtener_pools_por_libro(&self, libro_id: &str, usuario_id: Option<&str>) -> Result<Vec<Pool>, ErrorPeticion>;

    async fn eliminar_pool(&self, pool_id: &str, usuario_id: Option<&str>) -> Result<(), ErrorPeticion>;
}

pub fn validar_entero_seguro(campo: &str, valor: EnteroSeguro) -> Result<(), ErrorPeticion> {
    if valor.valor().unsigned_abs() <= LIMITE_ENTERO_SEGURO as u64 {
        Ok(())
    } else {
        Err(ErrorPeticion::nueva(
            400,
            format!(
                "El campo {campo} debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch."
            ),
        ))
    }
}

#[cfg(test)]
mod pruebas {
    use crate::modelos::EnteroSeguro;

    #[test]
    fn entero_seguro_dentro_del_limite_pasa() {
        assert!(super::validar_entero_seguro("monto", EnteroSeguro(9_007_199_254_740_881)).is_ok());
        assert!(super::validar_entero_seguro("monto", EnteroSeguro(-9_007_199_254_740_881)).is_ok());
    }

    #[test]
    fn entero_fuera_del_limite_falla_con_mensaje_de_ayuda() {
        let resultado = super::validar_entero_seguro("monto", EnteroSeguro(i64::MAX));
        assert!(resultado.is_err());
        assert_eq!(
            resultado.unwrap_err().mensaje,
            "El campo monto debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch."
        );
    }
}
