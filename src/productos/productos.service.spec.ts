import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Rol } from '../common/enums/rol.enum';
import { Categoria } from '../categorias/entities/categoria.entity';
import type { CategoriasService } from '../categorias/categorias.service';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { Usuario } from '../usuarios/entities/usuario.entity';
import type { UsuariosService } from '../usuarios/usuarios.service';
import { ProductosController } from './productos.controller';
import { UpdateStockDto } from './dto/update-stock.dto';
import { Producto } from './entities/producto.entity';
import { ProductosService } from './productos.service';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

describe('ProductosService.updateStock', () => {
  let service: ProductosService;
  let productoRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
  };

  beforeEach(() => {
    productoRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    service = new ProductosService(
      productoRepository as unknown as Repository<Producto>,
      {} as CategoriasService,
      {} as UsuariosService,
    );
  });

  it.each([
    ['owner', { id: 1, rol: Rol.USER }],
    ['admin', { id: 2, rol: Rol.ADMIN }],
  ])('updates only stock for an authorized %s', async (_role, identity) => {
    const producto = makeProducto(1);
    productoRepository.findOne.mockResolvedValue(producto);
    productoRepository.save.mockImplementation((saved) =>
      Promise.resolve(saved),
    );
    const currentUser: AuthenticatedUser = {
      ...identity,
      email: 'user@example.com',
      nombre: 'User',
    };

    const updated = await service.updateStock(5, { stock: 25 }, currentUser);

    expect(updated.stock).toBe(25);
    expect(updated.nombre).toBe('Producto');
    expect(updated.precio).toBe(19.99);
    expect(updated.activo).toBe(true);
    expect(updated.categoria.id).toBe(3);
    expect(updated.usuario.id).toBe(1);
    expect(productoRepository.save).toHaveBeenCalledWith(producto);
  });

  it('rejects a user who does not own the product', async () => {
    productoRepository.findOne.mockResolvedValue(makeProducto(1));

    await expect(
      service.updateStock(
        5,
        { stock: 25 },
        {
          id: 2,
          email: 'other@example.com',
          nombre: 'Other',
          rol: Rol.USER,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(productoRepository.save).not.toHaveBeenCalled();
  });

  it('returns not found for a missing product', async () => {
    productoRepository.findOne.mockResolvedValue(null);

    await expect(
      service.updateStock(
        999,
        { stock: 25 },
        {
          id: 1,
          email: 'user@example.com',
          nombre: 'User',
          rol: Rol.USER,
        },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('UpdateStockDto validation', () => {
  const validationPipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });

  const validate = (value: object) =>
    validationPipe.transform(value, {
      type: 'body',
      metatype: UpdateStockDto,
    });

  it('accepts a non-negative integer', async () => {
    const dto = await validate({ stock: 25 });

    expect(dto).toEqual({ stock: 25 });
  });

  it.each([
    ['negative values', { stock: -1 }],
    ['decimal values', { stock: 1.5 }],
    ['string values', { stock: '25' }],
    ['other product fields', { stock: 25, precio: 50 }],
  ])('rejects %s', async (_description, body) => {
    await expect(validate(body)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ProductosController.updateStock', () => {
  it('requires JwtAuthGuard', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      ProductosController.prototype.updateStock,
    );

    expect(guards).toContain(JwtAuthGuard);
  });
});

function makeProducto(ownerId: number): Producto {
  return Object.assign(new Producto(), {
    id: 5,
    nombre: 'Producto',
    descripcion: 'Descripción',
    precio: 19.99,
    stock: 3,
    activo: true,
    categoria: Object.assign(new Categoria(), { id: 3 }),
    usuario: Object.assign(new Usuario(), { id: ownerId }),
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  });
}
