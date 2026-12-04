import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CategoriasService } from '../categorias/categorias.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { Rol } from '../common/enums/rol.enum';
import { UsuariosService } from '../usuarios/usuarios.service';
import { CreateProductoDto } from './dto/create-producto.dto';
import { UpdateStockDto } from './dto/update-stock.dto';
import { UpdateProductoDto } from './dto/update-producto.dto';
import { Producto } from './entities/producto.entity';

@Injectable()
export class ProductosService {
  constructor(
    @InjectRepository(Producto)
    private readonly productoRepository: Repository<Producto>,
    private readonly categoriasService: CategoriasService,
    private readonly usuariosService: UsuariosService,
  ) {}

  async create(
    createProductoDto: CreateProductoDto,
    usuarioId: number,
  ): Promise<Producto> {
    const { categoriaId, ...productoData } = createProductoDto;
    const categoria = await this.categoriasService.findOne(categoriaId);
    const usuario = await this.usuariosService.findOne(usuarioId);

    const producto = this.productoRepository.create({
      ...productoData,
      categoria,
      usuario,
    });

    return this.productoRepository.save(producto);
  }

  async findAll(): Promise<Producto[]> {
    return this.productoRepository.find({
      relations: { categoria: true, usuario: true },
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Producto> {
    const producto = await this.productoRepository.findOne({
      where: { id },
      relations: { categoria: true, usuario: true },
    });

    if (!producto) {
      throw new NotFoundException(`Producto con ID ${id} no encontrado`);
    }

    return producto;
  }

  async update(
    id: number,
    updateProductoDto: UpdateProductoDto,
    currentUser: AuthenticatedUser,
  ): Promise<Producto> {
    const producto = await this.findOne(id);
    this.verifyOwnershipOrAdmin(producto, currentUser);

    const { categoriaId, ...productoData } = updateProductoDto;

    if (categoriaId) {
      producto.categoria = await this.categoriasService.findOne(categoriaId);
    }

    const updated = this.productoRepository.merge(producto, productoData);
    return this.productoRepository.save(updated);
  }

  async updateStock(
    id: number,
    updateStockDto: UpdateStockDto,
    currentUser: AuthenticatedUser,
  ): Promise<Producto> {
    const producto = await this.findOne(id);
    this.verifyOwnershipOrAdmin(producto, currentUser);

    producto.stock = updateStockDto.stock;
    return this.productoRepository.save(producto);
  }

  async remove(
    id: number,
    currentUser: AuthenticatedUser,
  ): Promise<{ message: string }> {
    const producto = await this.findOne(id);
    this.verifyOwnershipOrAdmin(producto, currentUser);

    await this.productoRepository.remove(producto);
    return { message: `Producto con ID ${id} eliminado correctamente` };
  }

  private verifyOwnershipOrAdmin(
    producto: Producto,
    currentUser: AuthenticatedUser,
  ): void {
    const isOwner = producto.usuario?.id === currentUser.id;
    const isAdmin = currentUser.rol === Rol.ADMIN;

    if (!isOwner && !isAdmin) {
      throw new ForbiddenException(
        'No tienes permisos para modificar o eliminar este producto',
      );
    }
  }
}
