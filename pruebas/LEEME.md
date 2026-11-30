# Pruebas de NuPlan

Batería de las dos apps de Rosana (NuPlan en /herramientas/ y la app de la consultante en /mi-plan/) y de las funciones de /api.
Corre todo en la máquina: sirve `nuplan-vercel` como Vercel (vercel.json), con Supabase y el webhook de GHL simulados en memoria.
Nada sale a internet: ni Supabase de verdad, ni GHL, ni Resend, ni la IA.

    npm install            # una vez (trae @supabase/supabase-js para el navegador)
    ./todas.sh             # todas; o ./todas.sh n1_plan m1_miplan
    SITIO=/otra/copia/nuplan-vercel ./todas.sh

| Archivo | Qué prueba |
|---|---|
| u1_porciones | plan/porciones-ro.js: reparto, desayuno de Ro, nombres de los grupos, opciones, macros, menú |
| a1_api | /api/alta y /api/comunidad: permisos, celular, que nada salga dos veces, qué viaja a GHL |
| h1_paginas | todas las páginas cargan y las rutas de vercel.json |
| n1_plan | NuPlan: plan por porciones, editar, guardar, mail, mandar a la app, impreso ≤ 6 hojas |
| n2_consulta | NuPlan: nueva consulta en todas las empresas, persona nueva, escalas, cintura, laboratorio |
| n3_alta | NuPlan → Programa: dar de alta a una consultante, punta a punta |
| n4_habitos | NuPlan: cuestionario de hábitos con puntaje, perfil, micro hábitos sugeridos y su día con horarios (y plan/habitos-ro.js) |
| m1_miplan | App de la consultante: entrar con código, «Tu plan de Rosana», comunidad e hitos |

Requisitos: Node 20+ y Playwright con Chromium (`require("playwright")`).
