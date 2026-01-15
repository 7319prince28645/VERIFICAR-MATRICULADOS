const puppeteer = require('puppeteer');

/**
 * Autentica al usuario en el sistema SENATI
 * @param {object} page - Página de Puppeteer
 * @param {string} usuario - Usuario para autenticación
 * @param {string} password - Contraseña para autenticación
 */
async function autenticarUsuario(page, usuario, password) {
  console.log('Iniciando autenticación...');
  
  // Navegar a la página de login
  const loginUrl = 'https://apex.senati.edu.pe/apex/f?p=EXZSPAC:PACBUPI:10184246420369:::::';
  
  await page.goto(loginUrl, {
    waitUntil: 'networkidle2',
    timeout: 30000
  });

  // Esperar a que la página esté lista
  await page.waitForSelector('input', { timeout: 30000 });
  await page.waitForTimeout(1000); // Reducido para mayor velocidad

  // Buscar todos los inputs en la página
  const allInputs = await page.$$('input');
  console.log(`Encontrados ${allInputs.length} inputs en la página`);

  let usuarioInput = null;
  let passwordInput = null;

  // Buscar campos de usuario y contraseña
  for (const input of allInputs) {
    const inputType = await page.evaluate(el => el.type, input);
    const inputName = await page.evaluate(el => (el.name || el.id || '').toUpperCase(), input);
    const inputPlaceholder = await page.evaluate(el => (el.placeholder || '').toUpperCase(), input);
    
    console.log(`Input encontrado: type=${inputType}, name=${inputName}, placeholder=${inputPlaceholder}`);
    
    // Buscar campo de usuario (text)
    if (inputType === 'text' && !usuarioInput) {
      if (inputName.includes('USERNAME') || inputName.includes('USUARIO') || 
          inputName.includes('LOGIN') || inputPlaceholder.includes('USUARIO') ||
          inputPlaceholder.includes('USERNAME')) {
        usuarioInput = input;
        console.log('Campo de usuario encontrado por nombre/placeholder');
      }
    }
    
    // Buscar campo de contraseña
    if (inputType === 'password' && !passwordInput) {
      passwordInput = input;
      console.log('Campo de contraseña encontrado');
    }
  }

  // Si no encontramos por nombre, usar el primer input de texto y el primer password
  if (!usuarioInput) {
    for (const input of allInputs) {
      const inputType = await page.evaluate(el => el.type, input);
      if (inputType === 'text') {
        usuarioInput = input;
        console.log('Usando primer input de texto como campo de usuario');
        break;
      }
    }
  }

  if (!usuarioInput || !passwordInput) {
    throw new Error('No se pudieron encontrar los campos de usuario y contraseña');
  }

  // Ingresar credenciales
  console.log('Ingresando credenciales...');
  await usuarioInput.click({ clickCount: 3 });
  await page.waitForTimeout(100); // Reducido de 300 a 100
  await usuarioInput.type(usuario, { delay: 50 }); // Reducido de 100 a 50
  
  await passwordInput.click({ clickCount: 3 });
  await page.waitForTimeout(100); // Reducido de 300 a 100
  await passwordInput.type(password, { delay: 50 }); // Reducido de 100 a 50

  await page.waitForTimeout(1000); // Reducido de 1000 a 500

  // Buscar y hacer clic en el botón de login
  const loginButtonSelectors = [
    'button[type="submit"]',
    'input[type="submit"]',
    'button',
    'a.button',
    '[role="button"]',
    'input[value*="Ingresar" i]',
    'input[value*="Login" i]',
    'input[value*="Entrar" i]'
  ];

  let loginClicked = false;
  for (const selector of loginButtonSelectors) {
    try {
      const buttons = await page.$$(selector);
      for (const button of buttons) {
        const text = await page.evaluate(el => {
          return (el.textContent || el.value || el.title || el.innerText || '').trim();
        }, button);
        
        const textLower = text.toLowerCase();
        if (textLower.includes('ingresar') || textLower.includes('login') || 
            textLower.includes('entrar') || textLower.includes('iniciar') ||
            selector.includes('submit')) {
          await button.click();
          loginClicked = true;
          console.log(`Botón de login encontrado y clickeado: "${text}"`);
          break;
        }
      }
      if (loginClicked) break;
    } catch (e) {
      continue;
    }
  }

  // Si no se encontró botón, intentar con Enter
  if (!loginClicked) {
    try {
      await page.keyboard.press('Enter');
      loginClicked = true;
      console.log('Usando Enter para iniciar sesión');
    } catch (e) {
      console.log('No se pudo presionar Enter');
    }
  }

  // Esperar a que se complete el login - esperar navegación o elementos del dashboard
  console.log('Esperando confirmación de login...');
  
  try {
    // Esperar a que la navegación se complete o que aparezcan elementos del dashboard
    await Promise.race([
      page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {}),
      page.waitForSelector('a, button, [class*="menu"], [class*="dashboard"], [class*="welcome"]', { timeout: 30000 })
    ]);
    console.log('Navegación completada o dashboard detectado');
  } catch (e) {
    console.log('Esperando carga de página...');
    // Si no hay navegación, esperar a que cargue el contenido
    await page.waitForSelector('body', { timeout: 10000 });
    // Esperar a que la red esté inactiva
    await page.waitForTimeout(3000);
  }
  
  // Esperar un poco más para asegurar que todo esté cargado
  await page.waitForTimeout(1000); 
  
  try {
    // Verificar si hay errores de login visibles
    const loginFeedback = await page.evaluate(() => {
      const body = document.querySelector('body');
      return body ? body.innerText.toLowerCase() : '';
    });
  
    const errores = ['error', 'incorrecto', 'inválido', 'invalid'];
    if (errores.some(msg => loginFeedback.includes(msg))) {
      throw new Error('Credenciales inválidas o error de portal.');
    }
  } catch (e) {
    if (e.message === 'Credenciales inválidas o error de portal.') {
      await page.screenshot({ path: 'fallo_login.png' });
      throw e;
    }
    console.log('Verificación post-login continuada: ' + e.message);
  }
  
  console.log('Login completado exitosamente');
}

/**
 * Verifica la matrícula de múltiples alumnos en SENATI
 * @param {string[]} ids - Array de IDs de alumnos a verificar
 * @param {string} periodo - Período a verificar (ej: 202610, 202620)
 * @param {Function} onProgress - Callback para enviar resultados en tiempo real (opcional)
 * @returns {Promise<Array>} Array de resultados con el estado de cada ID
 */
async function verificarMatricula(ids, periodo, onProgress = null) {
  const browser = await puppeteer.launch({
    headless: true, // Modo headless para mayor velocidad
    defaultViewport: { width: 1280, height: 720 },
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });

  const resultados = [];

  try {
    const page = await browser.newPage();
    
    // Credenciales de autenticación
    const usuario = '001672204';
    const password = '211299';
    
    // PRIMERO: Autenticar al usuario
    await autenticarUsuario(page, usuario, password);
    
    // SEGUNDO: Buscar y hacer clic en "Busqueda De Alumnos" dentro de "Operaciones de Alumnos"
    console.log('Buscando opción "Busqueda De Alumnos" en "Operaciones de Alumnos"...');
    
    // Esperar a que cargue completamente el dashboard
    console.log('Esperando a que cargue el dashboard...');
    try {
      // Esperar a que aparezcan los enlaces del menú
      await page.waitForSelector('a, button, li a', { timeout: 10000 });
      await page.waitForTimeout(500); // Reducido para mayor velocidad
      console.log('Dashboard cargado completamente');
    } catch (e) {
      console.log('Esperando carga adicional de la página...');
      await page.waitForTimeout(1000); // Reducido para mayor velocidad
    }
    
    let busquedaClicked = false;
    
    // Primero intentar buscar todos los enlaces y elementos clickeables
    const allLinks = await page.$$('a, button, [role="link"], [role="button"], li a, li, div[onclick], span[onclick]');
    
    console.log(`Encontrados ${allLinks.length} elementos clickeables`);
    
    // Buscar específicamente "Busqueda De Alumnos" (con mayúsculas como aparece en la página)
    for (const element of allLinks) {
      try {
        const text = await page.evaluate(el => {
          // Obtener texto del elemento y de sus hijos
          let fullText = el.textContent || el.innerText || el.value || el.title || el.getAttribute('aria-label') || '';
          // Si es un elemento contenedor, buscar también en los hijos directos
          if (el.children.length > 0) {
            const childTexts = Array.from(el.children).map(child => child.textContent || child.innerText || '').join(' ');
            if (childTexts.trim()) {
              fullText = (fullText + ' ' + childTexts).trim();
            }
          }
          return fullText.trim();
        }, element);
        
        const textOriginal = text;
        const textLower = text.toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, ''); // Remover acentos
        
        // Buscar coincidencias exactas o parciales
        if (textOriginal.includes('Busqueda De Alumnos') || 
            textOriginal.includes('Busqueda de Alumnos') ||
            textOriginal.includes('Búsqueda De Alumnos') ||
            textOriginal.includes('Búsqueda de Alumnos') ||
            textLower === 'busqueda de alumnos' ||
            (textLower.includes('busqueda') && textLower.includes('alumnos') && !textLower.includes('nueva version'))) {
          
          // Verificar que el elemento sea clickeable
          const isClickable = await page.evaluate(el => {
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && 
                   style.visibility !== 'hidden' && 
                   style.pointerEvents !== 'none' &&
                   (el.tagName === 'A' || el.tagName === 'BUTTON' || el.onclick || el.getAttribute('href') || el.getAttribute('role') === 'button' || el.getAttribute('role') === 'link');
          }, element);
          
          if (isClickable) {
            await element.click();
            busquedaClicked = true;
            console.log(`Enlace "Busqueda De Alumnos" encontrado y clickeado: "${textOriginal.substring(0, 50)}"`);
            break;
          }
        }
      } catch (e) {
        continue;
      }
    }
    
    // Si no se encontró, intentar con XPath
    if (!busquedaClicked) {
      console.log('Intentando buscar con XPath...');
      try {
        const xpathQueries = [
          "//a[contains(text(), 'Busqueda De Alumnos')]",
          "//a[contains(text(), 'Busqueda de Alumnos')]",
          "//a[contains(translate(text(), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'), 'Busqueda De Alumnos')]",
          "//a[contains(translate(text(), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'), 'Busqueda de Alumnos')]",
          "//li[contains(text(), 'Busqueda De Alumnos')]//a",
          "//li[contains(text(), 'Busqueda de Alumnos')]//a",
          "//*[contains(text(), 'Busqueda De Alumnos')]",
          "//*[contains(translate(text(), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'), 'Busqueda') and contains(translate(text(), 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU'), 'Alumnos')]"
        ];
        
        for (const xpath of xpathQueries) {
          try {
            const elements = await page.$x(xpath);
            if (elements.length > 0) {
              // Buscar el primer elemento clickeable
              for (const el of elements) {
                try {
                  const tagName = await page.evaluate(el => el.tagName, el);
                  if (tagName === 'A' || tagName === 'BUTTON') {
                    await el.click();
                    busquedaClicked = true;
                    console.log('Enlace encontrado mediante XPath');
                    break;
                  } else {
                    // Si no es clickeable directamente, buscar un enlace hijo
                    const link = await el.$('a');
                    if (link) {
                      await link.click();
                      busquedaClicked = true;
                      console.log('Enlace encontrado mediante XPath (hijo)');
                      break;
                    }
                  }
                } catch (e) {
                  continue;
                }
              }
              if (busquedaClicked) break;
            }
          } catch (e) {
            continue;
          }
        }
      } catch (e) {
        console.log('Error en búsqueda XPath:', e.message);
      }
    }
    
    // Último intento: buscar por href o cualquier coincidencia
    if (!busquedaClicked) {
      console.log('Intentando búsqueda alternativa...');
      const fallbackLinks = await page.$$('a');
      for (const link of fallbackLinks) {
        try {
          const href = await page.evaluate(el => el.href || '', link);
          const text = await page.evaluate(el => (el.textContent || el.innerText || '').trim(), link);
          const textLower = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          
          if (href.toLowerCase().includes('busqueda') || 
              href.toLowerCase().includes('alumnos') ||
              (textLower.includes('busqueda') && textLower.includes('alumnos') && !textLower.includes('nueva'))) {
            await link.click();
            busquedaClicked = true;
            console.log(`Enlace encontrado por href/texto: "${text.substring(0, 50)}"`);
            break;
          }
        } catch (e) {
          continue;
        }
      }
    }
    
    if (!busquedaClicked) {
      // Mostrar todos los enlaces disponibles para debugging
      console.log('\n=== DEBUG: Enlaces disponibles en la página ===');
      const debugLinks = await page.$$('a');
      for (let i = 0; i < Math.min(debugLinks.length, 20); i++) {
        try {
          const text = await page.evaluate(el => (el.textContent || el.innerText || '').trim(), debugLinks[i]);
          if (text) {
            console.log(`- "${text.substring(0, 80)}"`);
          }
        } catch (e) {
          continue;
        }
      }
      throw new Error('No se pudo encontrar el enlace "Busqueda De Alumnos" en "Operaciones de Alumnos". Verifique que esté visible en la página.');
    }
    
    // Esperar a que cargue la página de búsqueda completamente
    console.log('Esperando a que cargue la página de búsqueda...');
    try {
      // Esperar navegación si hay cambio de página
      await Promise.race([
        page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {}),
        page.waitForSelector('input[type="text"], input[type="number"]', { timeout: 30000 })
      ]);
    } catch (e) {
      console.log('Esperando carga adicional...');
    }
    
    // Esperar a que aparezcan los campos de entrada
    await page.waitForSelector('input[type="text"], input[type="number"]', { timeout: 30000 });
    // Esperar a que la página esté completamente cargada
    await page.waitForFunction(() => {
      return document.readyState === 'complete';
    }, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(3000); // Tiempo adicional para renderizado
    console.log('Página de búsqueda cargada completamente');

    // Procesar cada ID
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i].trim();
      if (!id) continue;

      console.log(`Verificando ID: ${id} (${i + 1}/${ids.length})`);

      try {
        // Limpiar todos los campos de texto primero
        await page.evaluate(() => {
          const inputs = document.querySelectorAll('input[type="text"], input[type="number"]');
          inputs.forEach(input => {
            if (input.value) {
              input.value = '';
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.dispatchEvent(new Event('change', { bubbles: true }));
            }
          });
        });

        await page.waitForTimeout(500);

        // Buscar campo de ID
        const allInputs = await page.$$('input[type="text"], input[type="number"]');
        let idInput = null;
        
        for (const input of allInputs) {
          const inputName = await page.evaluate(el => (el.name || el.id || '').toUpperCase(), input);
          const inputPlaceholder = await page.evaluate(el => (el.placeholder || '').toUpperCase(), input);
          const inputLabel = await page.evaluate(el => {
            const label = el.closest('label') || document.querySelector(`label[for="${el.id}"]`);
            return label ? (label.textContent || '').toUpperCase() : '';
          }, input);
          
          console.log(`Input: name=${inputName}, placeholder=${inputPlaceholder}, label=${inputLabel}`);
          
          // Buscar campo de ID (el primero que tenga "ID" en su label o que esté cerca de un label con "ID")
          if (!idInput && (inputLabel.includes('ID') || inputLabel === 'ID' || 
              inputPlaceholder.includes('ID') || inputName.includes('ID'))) {
            idInput = input;
            console.log('Campo de ID encontrado');
            break;
          }
        }
        
        // Si no encontramos por nombre, usar el primer input (que debería ser el de ID)
        if (!idInput && allInputs.length > 0) {
          idInput = allInputs[0];
          console.log('Usando primer input como campo de ID');
        }
        
        if (!idInput) {
          throw new Error('No se pudo encontrar el campo de ID');
        }
        
        // Ingresar ID
        console.log(`Ingresando ID: ${id}`);
        await idInput.click({ clickCount: 3 });
        await idInput.type(id, { delay: 50 }); 
        
        await page.waitForTimeout(500);

        // Validar que los 2 checkboxes estén activos (marcados)
        console.log('Validando que los checkboxes estén activos...');
        const allCheckboxes = await page.$$('input[type="checkbox"]');
        
        let datosMatriculasChecked = false;
        let datosEstadoCuentaChecked = false;
        
        for (const checkbox of allCheckboxes) {
          try {
            // Obtener el texto asociado al checkbox
            const checkboxInfo = await page.evaluate(el => {
              const label = el.closest('label') || document.querySelector(`label[for="${el.id}"]`);
              const labelText = label ? (label.textContent || label.innerText || '').trim() : '';
              
              const parent = el.parentElement;
              const parentText = parent ? (parent.textContent || parent.innerText || '').trim() : '';
              
              return {
                label: labelText,
                parentText: parentText,
                checked: el.checked
              };
            }, checkbox);
            
            const textoCompleto = (checkboxInfo.label + ' ' + checkboxInfo.parentText).toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, ''); // Remover acentos
            
            // Buscar checkbox "Datos matriculas"
            if (!datosMatriculasChecked && 
                (textoCompleto.includes('datos matriculas') || 
                 textoCompleto.includes('datos matricula') ||
                 textoCompleto.includes('matriculas'))) {
              if (!checkboxInfo.checked) {
                await checkbox.click();
                console.log('Checkbox "Datos matriculas" marcado');
              } else {
                console.log('Checkbox "Datos matriculas" ya estaba marcado');
              }
              datosMatriculasChecked = true;
            }
            
            // Buscar checkbox "Datos estado cuenta"
            if (!datosEstadoCuentaChecked && 
                (textoCompleto.includes('datos estado cuenta') || 
                 textoCompleto.includes('estado cuenta') ||
                 textoCompleto.includes('estado de cuenta'))) {
              if (!checkboxInfo.checked) {
                await checkbox.click();
                console.log('Checkbox "Datos estado cuenta" marcado');
              } else {
                console.log('Checkbox "Datos estado cuenta" ya estaba marcado');
              }
              datosEstadoCuentaChecked = true;
            }
          } catch (e) {
            console.log('Error al procesar checkbox:', e.message);
            continue;
          }
        }

        // Verificar que ambos checkboxes estén marcados
        if (!datosMatriculasChecked) {
          throw new Error('No se encontró el checkbox "Datos matriculas"');
        }
        
        if (!datosEstadoCuentaChecked) {
          throw new Error('No se encontró el checkbox "Datos estado cuenta"');
        }
        
        // Verificar que ambos estén realmente marcados
        const checkboxesFinales = await page.$$('input[type="checkbox"]');
        let ambosMarcados = true;
        for (const checkbox of checkboxesFinales) {
          const info = await page.evaluate(el => {
            const label = el.closest('label') || document.querySelector(`label[for="${el.id}"]`);
            const labelText = label ? (label.textContent || label.innerText || '').trim() : '';
            return {
              label: labelText.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
              checked: el.checked
            };
          }, checkbox);
          
          if ((info.label.includes('matriculas') || info.label.includes('estado cuenta')) && !info.checked) {
            ambosMarcados = false;
            console.log(`ADVERTENCIA: Checkbox "${info.label}" no está marcado`);
          }
        }
        
        if (!ambosMarcados) {
          throw new Error('Los checkboxes no están marcados correctamente');
        }
        
        console.log('✓ Ambos checkboxes están activos');
        await page.waitForTimeout(500);

        // Buscar y hacer clic en el enlace "Buscar por ID" (es un <a> con clase t12Button)
        console.log('Buscando enlace "Buscar por ID"...');
        
        // Primero buscar específicamente el enlace con clase t12Button
        let buscarButtonClicked = false;
        
        try {
          // Buscar por selector específico: a.t12Button
          const t12Buttons = await page.$$('a.t12Button, a[class*="t12Button"], a[class*="Button"]');
          console.log(`Encontrados ${t12Buttons.length} enlaces con clase Button`);
          
          for (const link of t12Buttons) {
            try {
              const text = await page.evaluate(el => {
                return (el.textContent || el.innerText || el.value || el.title || '').trim();
              }, link);
              
              const href = await page.evaluate(el => el.href || el.getAttribute('href') || '', link);
              
              console.log(`Enlace encontrado: texto="${text}", href="${href.substring(0, 100)}"`);
              
              const textLower = text.toLowerCase();
              if (textLower.includes('buscar por id') || 
                  (textLower.includes('buscar') && textLower.includes('id')) ||
                  href.includes('BUSCA_ID')) {
                await link.click();
                buscarButtonClicked = true;
                console.log(`✓ Enlace "Buscar por ID" clickeado: "${text}"`);
                break;
              }
            } catch (e) {
              console.log('Error al procesar enlace:', e.message);
              continue;
            }
          }
        } catch (e) {
          console.log('Error al buscar enlaces t12Button:', e.message);
        }
        
        // Si no se encontró, buscar en todos los enlaces
        if (!buscarButtonClicked) {
          console.log('Buscando en todos los enlaces...');
          const allLinks = await page.$$('a');
          
          for (const link of allLinks) {
            try {
              const text = await page.evaluate(el => {
                return (el.textContent || el.innerText || el.value || el.title || '').trim();
              }, link);
              
              const href = await page.evaluate(el => el.href || el.getAttribute('href') || '', link);
              
              const textLower = text.toLowerCase();
              if (textLower.includes('buscar por id') || 
                  (textLower.includes('buscar') && textLower.includes('id')) ||
                  href.includes('BUSCA_ID')) {
                await link.click();
                buscarButtonClicked = true;
                console.log(`✓ Enlace "Buscar por ID" clickeado: "${text}"`);
                break;
              }
            } catch (e) {
              continue;
            }
          }
        }
        
        // Si aún no se encontró, buscar en botones
        if (!buscarButtonClicked) {
          console.log('Buscando en botones...');
          const allButtons = await page.$$('button, input[type="submit"], [role="button"]');
          
          for (const button of allButtons) {
            try {
              const text = await page.evaluate(el => {
                return (el.textContent || el.innerText || el.value || el.title || '').trim();
              }, button);
              
              const textLower = text.toLowerCase();
              if (textLower.includes('buscar por id') || 
                  (textLower.includes('buscar') && textLower.includes('id'))) {
                await button.click();
                buscarButtonClicked = true;
                console.log(`✓ Botón "Buscar por ID" clickeado: "${text}"`);
                break;
              }
            } catch (e) {
              continue;
            }
          }
        }
        
        if (!buscarButtonClicked) {
          throw new Error('No se pudo encontrar el enlace/botón "Buscar por ID"');
        }

        // Esperar a que aparezca el popup/cuadrito al costado
        console.log('Esperando a que aparezca el popup/cuadrito...');
        await page.waitForTimeout(1000);
        
        // Buscar el popup/cuadrito (puede ser un div, panel, modal, etc.)
        try {
          // Esperar a que aparezca algún elemento de popup/modal/panel
          await page.waitForSelector(
            'td.t12Header, table',
            { timeout: 10000 } // Reducido para mayor velocidad
          );
          console.log('Popup/cuadrito detectado');
        } catch (e) {
          console.log('Esperando popup adicional...');
          await page.waitForTimeout(800); // Reducido para mayor velocidad
        }
        
        // Buscar el período en la tabla dentro del contenedor "Datos de Matricula para"
        console.log('Buscando período en la tabla "Datos de Matricula para"...');
        
        // Esperar a que aparezca el td.t12Header con "Datos de Matricula para"
        try {
          await page.waitForSelector('td.t12Header', { timeout: 10000 }); // Reducido para mayor velocidad
          await page.waitForTimeout(300); // Reducido para mayor velocidad
        } catch (e) {
          console.log('Esperando tabla adicional...');
          await page.waitForTimeout(500); // Reducido para mayor velocidad
        }
        
        const primerPeriodo = await page.evaluate((periodoBuscado) => {
          // Buscar el td.t12Header que contiene "Datos de Matricula para"
          const allHeaders = document.querySelectorAll('td.t12Header');
          let tablaContenedora = null;
          
          for (const header of allHeaders) {
            const texto = (header.textContent || header.innerText || '').trim();
            if (texto.includes('Datos de Matricula para')) {
              // Encontrar la tabla más cercana a este header
              let elemento = header.parentElement;
              while (elemento && elemento.tagName !== 'TABLE' && elemento.tagName !== 'BODY') {
                elemento = elemento.parentElement;
              }
              
              if (elemento && elemento.tagName === 'TABLE') {
                tablaContenedora = elemento;
                console.log('Tabla "Datos de Matricula para" encontrada');
                break;
              }
              
              // Si no encontramos la tabla padre, buscar la siguiente tabla en el DOM
              let siguiente = header;
              while (siguiente) {
                siguiente = siguiente.nextElementSibling;
                if (siguiente && siguiente.tagName === 'TABLE') {
                  tablaContenedora = siguiente;
                  break;
                }
              }
              
              if (tablaContenedora) break;
            }
          }
          
          if (!tablaContenedora) {
            // Si no encontramos la tabla específica, buscar en todas las tablas
            console.log('Buscando en todas las tablas...');
            tablaContenedora = document.querySelector('table');
          }
          
          if (!tablaContenedora) {
            return null;
          }
          
          // Buscar el enlace <a> con texto "Periodo" que tiene href con apex.widget.report.sort
          const allLinks = tablaContenedora.querySelectorAll('a');
          let periodoColumnIndex = -1;
          
          for (const link of allLinks) {
            const linkText = (link.textContent || link.innerText || '').trim();
            const linkHref = link.getAttribute('href') || '';
            
            if (linkText === 'Periodo' && linkHref.includes('apex.widget.report.sort')) {
              // Encontrar el índice de la columna
              const headerRow = link.closest('tr') || tablaContenedora.querySelector('thead tr') || tablaContenedora.querySelector('tr:first-child');
              if (headerRow) {
                const cells = headerRow.querySelectorAll('th, td');
                for (let i = 0; i < cells.length; i++) {
                  if (cells[i].contains(link) || cells[i] === link.parentElement) {
                    periodoColumnIndex = i;
                    console.log(`Columna "Periodo" encontrada en índice ${i}`);
                    break;
                  }
                }
              }
              break;
            }
          }
          
          // Si no encontramos por el enlace, buscar por texto "Periodo" en headers
          if (periodoColumnIndex === -1) {
            const headers = tablaContenedora.querySelectorAll('th, thead td, tr:first-child td');
            for (let i = 0; i < headers.length; i++) {
              const headerText = (headers[i].textContent || headers[i].innerText || '').trim();
              if (headerText === 'Periodo' || headerText.toUpperCase().includes('PERIODO')) {
                periodoColumnIndex = i;
                console.log(`Columna "Periodo" encontrada por texto en índice ${i}`);
                break;
              }
            }
          }
          
          if (periodoColumnIndex === -1) {
            console.log('No se encontró la columna "Periodo"');
            return null;
          }
          
          // Buscar el primer td.t12data en la columna Periodo
          const rows = tablaContenedora.querySelectorAll('tbody tr, tr');
          for (const row of rows) {
            // Saltar la fila de headers
            if (row.querySelector('th') || row.querySelector('td.t12Header')) {
              continue;
            }
            
            const cells = row.querySelectorAll('td');
            if (cells.length > periodoColumnIndex) {
              const cell = cells[periodoColumnIndex];
              
              // Verificar que sea td.t12data
              if (cell.classList.contains('t12data')) {
                const texto = (cell.textContent || cell.innerText || '').trim();
                
                // Buscar período en formato 202610 (6 dígitos)
                const periodoMatch = texto.match(/^(\d{6})$/);
                if (periodoMatch) {
                  return periodoMatch[1];
                }
                
                // También buscar en formato 2026-10, 2026/10, etc.
                const periodoRegex = /(\d{4})[\s\-/]?(\d{2})/;
                const match = texto.match(periodoRegex);
                if (match) {
                  const año = match[1];
                  const semestre = match[2];
                  return año + semestre;
                }
              }
            }
          }
          
          return null;
        }, periodo);
        
        console.log(`Primer período encontrado en popup: ${primerPeriodo || 'No encontrado'}`);
        console.log(`Período buscado: ${periodo}`);
        
        // Comparar el primer período encontrado con el período ingresado
        const periodoNormalizado = periodo.replace(/[\s\-/]/g, '');
        const primerPeriodoNormalizado = primerPeriodo ? primerPeriodo.replace(/[\s\-/]/g, '') : '';
        
        const estaMatriculado = primerPeriodoNormalizado === periodoNormalizado;

        const resultado = {
          id: id,
          matriculado: estaMatriculado,
          periodo: periodo,
          mensaje: estaMatriculado 
            ? `Matriculado en período ${periodo}` 
            : `No matriculado en período ${periodo}`
        };
        
        resultados.push(resultado);
        
        // Enviar resultado en tiempo real si hay callback
        if (onProgress) {
          onProgress(resultado);
        }
        
        console.log(`✓ ID ${id}: ${estaMatriculado ? 'MATRICULADO' : 'NO MATRICULADO'} (${i + 1}/${ids.length})`);

        // Esperar antes de la siguiente búsqueda
        await page.waitForTimeout(300); // Reducido para mayor velocidad

      } catch (error) {
        console.error(`Error al verificar ID ${id}:`, error.message);
        const resultadoError = {
          id: id,
          matriculado: false,
          periodo: periodo,
          mensaje: `Error: ${error.message}`,
          error: true
        };
        resultados.push(resultadoError);
        
        // Enviar error en tiempo real si hay callback
        if (onProgress) {
          onProgress(resultadoError);
        }
      }
    }

  } catch (error) {
    console.error('Error general:', error);
    throw error;
  } finally {
    await browser.close();
  }

  return resultados;
}

module.exports = { verificarMatricula };

