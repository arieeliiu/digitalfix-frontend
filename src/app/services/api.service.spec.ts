import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MSAL_INTERCEPTOR_CONFIG, MsalInterceptor, MsalService, MsalBroadcastService } from '@azure/msal-angular';
import { Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { crearConfiguracionInterceptor } from '../config/msal.config';
import { ServicioApi } from './api.service';

describe('Conexión autenticada al Gateway', () => {
  const originalUrl = environment.apiGatewayUrl;
  const baseUrl = 'https://digitalfix.example.test/dev';
  const adquirirToken = vi.fn(() => of({ accessToken: 'token-de-prueba' }));
  let http: HttpTestingController;

  beforeEach(() => {
    environment.apiGatewayUrl = `${baseUrl}/`;
    adquirirToken.mockClear();
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptorsFromDi()),
      provideHttpClientTesting(),
      { provide: MSAL_INTERCEPTOR_CONFIG, useFactory: crearConfiguracionInterceptor },
      { provide: HTTP_INTERCEPTORS, useClass: MsalInterceptor, multi: true },
      { provide: MsalService, useValue: {
        instance: { getActiveAccount: () => ({ homeAccountId: 'cliente' }) },
        getLogger: () => ({ verbose: vi.fn(), info: vi.fn(), infoPii: vi.fn(), warning: vi.fn() }),
        acquireTokenSilent: adquirirToken,
      } },
      { provide: MsalBroadcastService, useValue: {} },
    ] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    environment.apiGatewayUrl = originalUrl;
  });

  it('consulta los técnicos registrados enviando el token solo al Gateway', () => {
    const tecnicos = [{ id: 'tecnico-01', nombre: 'Técnico demo', email: 'tecnico01@example.test' }];
    const respuesta = vi.fn();
    TestBed.inject(ServicioApi).listarTecnicos().subscribe(respuesta);
    const request = http.expectOne(`${baseUrl}/api/catalog/technicians`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    request.flush(tecnicos);
    expect(respuesta).toHaveBeenCalledWith(tecnicos);
  });

  it('consulta perfil conservando el stage y adjunta el access token', () => {
    TestBed.inject(ServicioApi).consultarPerfil().subscribe();
    const request = http.expectOne(`${baseUrl}/api/perfil`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    expect(adquirirToken).toHaveBeenCalledWith(expect.objectContaining({ scopes: [environment.entra.scopeApi] }));
    request.flush({ mensaje: 'Acceso autenticado a DigitalFix.' });
  });

  it.each([
    'https://otra-api.example.test/api/perfil',
    'https://digitalfix.example.test.evil.test/dev/api/perfil',
    `${baseUrl}/public/info`,
    'https://digitalfix.example.test/otro-stage/api/perfil',
  ])('no envía el token fuera de la API configurada: %s', (url) => {
    TestBed.inject(HttpClient).get(url).subscribe();
    const request = http.expectOne(url);
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(adquirirToken).not.toHaveBeenCalled();
    request.flush({});
  });

  it('no hace una llamada relativa cuando falta la URL', () => {
    environment.apiGatewayUrl = '';
    const error = vi.fn();
    TestBed.inject(ServicioApi).consultarPerfil().subscribe({ error });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'Falta configurar apiGatewayUrl.' }));
    http.expectNone(() => true);
  });

  it('consulta catálogo y órdenes y crea sin enviar identidad elegida por el cliente', () => {
    const api = TestBed.inject(ServicioApi);
    api.listarServicios().subscribe();
    api.listarOrdenes().subscribe();
    api.consultarOrden(1).subscribe();
    const datos = { servicioId: 1, descripcion: 'Revisión', direccion: 'Calle 123', solicitanteId: 'otra-persona' };
    api.crearOrden(datos).subscribe();
    for (const path of ['/api/catalog/services', '/api/workorders', '/api/workorders/1']) {
      const req = http.expectOne(r => r.url === `${baseUrl}${path}` && r.method === 'GET');
      expect(req.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
      req.flush(path.endsWith('/1') ? {} : []);
    }
    const creada = http.expectOne(r => r.url === `${baseUrl}/api/workorders` && r.method === 'POST');
    expect(creada.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    expect(creada.request.body).toEqual({ servicioId: 1, descripcion: 'Revisión', direccion: 'Calle 123' });
    creada.flush({ id: 1 }, { status: 201, statusText: 'Created' });
  });

  it('en desarrollo acepta HTTP solo en localhost (proxy de Angular)', () => {
    environment.apiGatewayUrl = 'http://localhost:4200';
    TestBed.inject(ServicioApi).consultarPerfil().subscribe();
    http.expectOne('http://localhost:4200/api/perfil').flush({ mensaje: 'ok' });
  });

  it.each(['http://digitalfix.example.test', 'http://192.168.1.10:8080'])(
    'rechaza HTTP fuera de localhost: %s', (url) => {
      environment.apiGatewayUrl = url;
      const error = vi.fn();
      TestBed.inject(ServicioApi).consultarPerfil().subscribe({ error });
      expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('HTTPS') }));
      http.expectNone(() => true);
    });

  it('no llama al placeholder de la guía', () => {
    environment.apiGatewayUrl = 'https://<INVOKE-URL>';
    const api = TestBed.inject(ServicioApi);
    expect(api.estaConfigurada()).toBe(false);
    const error = vi.fn();
    api.listarServicios().subscribe({ error });
    expect(error).toHaveBeenCalled();
    http.expectNone(() => true);
  });

  it('consulta repuestos mediante GET autenticado al Gateway solo al suscribirse', () => {
    const consulta = TestBed.inject(ServicioApi).listarRepuestos();
    http.expectNone(() => true);
    consulta.subscribe();
    const req = http.expectOne(`${baseUrl}/api/catalog/spare-parts`);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    req.flush([]);
  });

  it.each(['POST', 'PUT', 'DELETE'])('%s de services usa Gateway, Bearer y contrato sin id', metodo => {
    const api = TestBed.inject(ServicioApi);
    const datos = { id: 99, nombre: 'Nombre', descripcion: 'Descripción', tarifa: 12345.67 };
    const consulta: Observable<unknown> = metodo === 'POST' ? api.crearServicio(datos)
      : metodo === 'PUT' ? api.actualizarServicio(3, datos) : api.eliminarServicio(3);
    http.expectNone(() => true);
    consulta.subscribe();
    const req = http.expectOne(`${baseUrl}/api/catalog/services${metodo === 'POST' ? '' : '/3'}`);
    expect(req.request.method).toBe(metodo);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    if (metodo !== 'DELETE') {
      expect(req.request.body).toEqual({ nombre: 'Nombre', descripcion: 'Descripción', tarifa: 12345.67 });
      expect(req.request.body).not.toHaveProperty('id');
      req.flush({ id: 3, ...req.request.body });
    } else {
      expect(req.request.body).toBeNull();
      req.flush(null, { status: 204, statusText: 'No Content' });
    }
  });

  it.each(['POST', 'PUT', 'DELETE'])('%s de spare-parts usa Gateway, Bearer y contrato sin id', metodo => {
    const api = TestBed.inject(ServicioApi);
    const datos = { id: 99, nombre: 'Nombre', descripcion: 'Descripción', stock: 0 };
    const consulta: Observable<unknown> = metodo === 'POST' ? api.crearRepuesto(datos)
      : metodo === 'PUT' ? api.actualizarRepuesto(3, datos) : api.eliminarRepuesto(3);
    http.expectNone(() => true);
    consulta.subscribe();
    const req = http.expectOne(`${baseUrl}/api/catalog/spare-parts${metodo === 'POST' ? '' : '/3'}`);
    expect(req.request.method).toBe(metodo);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    if (metodo !== 'DELETE') {
      expect(req.request.body).toEqual({ nombre: 'Nombre', descripcion: 'Descripción', stock: 0 });
      expect(req.request.body).not.toHaveProperty('id');
      req.flush({ id: 3, ...req.request.body });
    } else {
      expect(req.request.body).toBeNull();
      req.flush(null, { status: 204, statusText: 'No Content' });
    }
  });

  it('envía técnico y repuestos al cambiar estado', () => {
    const cambio = { status: 'ASIGNADA' as const, tecnicoId: 'tecnico-01', emailTecnico: 'tecnico@example.org', repuestos: [{ repuestoId: 3, cantidad: 2 }] };
    TestBed.inject(ServicioApi).cambiarEstadoOrden(42, cambio).subscribe();
    const req = http.expectOne(`${baseUrl}/api/workorders/42/status`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(cambio);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    req.flush({});
  });

  it.each([{ emailContacto: '' }, { emailContacto: null }, { emailTecnico: 'tecnico@example.org' }])('PATCH conserva omisiones, nulos y vacíos con Bearer: %s', contactos => {
    const datos = { ...contactos, actorId: 'ajeno' };
    TestBed.inject(ServicioApi).actualizarContactos(42, datos).subscribe();
    const req = http.expectOne(`${baseUrl}/api/workorders/42/contactos`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    expect(req.request.body).toEqual(contactos);
    req.flush({});
  });

  it('crea con correo sin enviar identidad y lo conserva en la respuesta', () => {
    const respuesta = vi.fn();
    TestBed.inject(ServicioApi).crearOrden({ servicioId: 1, descripcion: 'Prueba', direccion: 'Calle', emailContacto: 'cliente@example.org' }).subscribe(respuesta);
    const req = http.expectOne(`${baseUrl}/api/workorders`);
    expect(req.request.body.emailContacto).toBe('cliente@example.org');
    expect(req.request.body).not.toHaveProperty('solicitanteId');
    req.flush({ id: 42, emailContacto: 'cliente@example.org', emailTecnico: null });
    expect(respuesta).toHaveBeenCalledWith({ id: 42, emailContacto: 'cliente@example.org', emailTecnico: null });
  });
});
