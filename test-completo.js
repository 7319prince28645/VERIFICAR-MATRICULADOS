const { verificarMatricula } = require('./scraper');

// Prueba completa del flujo
async function test() {
  console.log('=== PRUEBA COMPLETA DEL FLUJO ===\n');
  
  try {
    const ids = ['001748153'];
    const periodo = '202610';
    
    console.log('Credenciales de autenticación:');
    console.log('- Usuario: 001672204');
    console.log('- Contraseña: 211299\n');
    
    console.log('Datos de verificación:');
    console.log(`- ID: ${ids[0]}`);
    console.log(`- Período: ${periodo}\n`);
    
    console.log('Iniciando proceso completo...\n');
    console.log('==========================================\n');
    
    const resultados = await verificarMatricula(ids, periodo);
    
    console.log('\n==========================================');
    console.log('=== RESULTADOS FINALES ===');
    console.log(JSON.stringify(resultados, null, 2));
    
    if (resultados.length > 0) {
      const resultado = resultados[0];
      console.log('\n=== RESUMEN ===');
      console.log(`ID: ${resultado.id}`);
      console.log(`Período: ${resultado.periodo}`);
      console.log(`Matriculado: ${resultado.matriculado ? 'SÍ' : 'NO'}`);
      console.log(`Mensaje: ${resultado.mensaje}`);
      if (resultado.error) {
        console.log(`Error: ${resultado.error}`);
      }
    }
    
  } catch (error) {
    console.error('\n=== ERROR EN EL PROCESO ===');
    console.error('Mensaje:', error.message);
    if (error.stack) {
      console.error('\nStack trace:');
      console.error(error.stack);
    }
    process.exit(1);
  }
}

test();

