import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { supabase } from '../../lib/supabase';

const CLOUDINARY_CLOUD_NAME = 'dbzdcqn4i';
const CLOUDINARY_UPLOAD_PRESET = 'stockvecino_preset';

interface ProductoTienda {
    id: string;
    codigo: string;
    nombre: string;
    marca: string;
    precio: number;
    stock: number;
    imagen: string;
}

const CATALOGO_INICIAL: ProductoTienda[] = [
    {
        id: '1',
        codigo: '7501055300075',
        nombre: 'Refresco Coca-Cola 600ml',
        marca: 'Coca-Cola',
        precio: 19.0,
        stock: 15,
        imagen: 'https://images.openfoodfacts.org/images/products/750/105/530/0075/front_es.46.400.jpg',
    },
    {
        id: '2',
        codigo: '7501055310883',
        nombre: 'Agua Purificada Ciel 1L',
        marca: 'Ciel',
        precio: 14.0,
        stock: 24,
        imagen: 'https://images.openfoodfacts.org/images/products/750/105/531/0883/front_es.22.400.jpg',
    },
    {
        id: '3',
        codigo: '7501000111206',
        nombre: 'Pan Blanco Grande 680g',
        marca: 'Bimbo',
        precio: 46.5,
        stock: 8,
        imagen: 'https://images.openfoodfacts.org/images/products/750/100/011/1206/front_es.72.400.jpg',
    },
    {
        id: '4',
        codigo: '7501020548532',
        nombre: 'Leche Entera 1 Litro',
        marca: 'Lala',
        precio: 28.0,
        stock: 12,
        imagen: 'https://images.openfoodfacts.org/images/products/750/102/054/8532/front_es.36.400.jpg',
    },
];

export default function HomeScreen() {
    const [nombreUsuario, setNombreUsuario] = useState('');
    const [perfilUsuario, setPerfilUsuario] = useState<'Cliente' | 'Tendero'>('Cliente');
    const [cargandoPerfil, setCargandoPerfil] = useState(true);

    // Estado del catálogo y búsqueda
    const [productos, setProductos] = useState<ProductoTienda[]>(CATALOGO_INICIAL);
    const [busqueda, setBusqueda] = useState('');
    const [productoExterno, setProductoExterno] = useState<any>(null);
    const [buscandoApi, setBuscandoApi] = useState(false);

    // Estado Cliente (Lista / Carrito)
    const [carrito, setCarrito] = useState<{ producto: ProductoTienda; cantidad: number }[]>([]);

    // Estado Tendero (Alta de nuevo producto con Cloudinary)
    const [mostrarFormNuevo, setMostrarFormNuevo] = useState(false);
    const [nuevoNombre, setNuevoNombre] = useState('');
    const [nuevoPrecio, setNuevoPrecio] = useState('');
    const [nuevoCodigo, setNuevoCodigo] = useState('');
    const [fotoNubeUrl, setFotoNubeUrl] = useState<string | null>(null);
    const [subiendoFoto, setSubiendoFoto] = useState(false);

    useEffect(() => {
        const obtenerPerfil = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                    const { data } = await supabase
                        .from('usuarios')
                        .select('nombre, perfil')
                        .eq('id', user.id)
                        .single();

                    if (data) {
                        setNombreUsuario(data.nombre);
                        setPerfilUsuario(data.perfil === 'Tendero' ? 'Tendero' : 'Cliente');
                    }
                }
            } catch (error) {
                console.error(error);
            } finally {
                setCargandoPerfil(false);
            }
        };
        obtenerPerfil();
    }, []);

    // Filtrar productos locales por nombre o código
    const productosFiltrados = productos.filter(
        (p) =>
            p.nombre.toLowerCase().includes(busqueda.toLowerCase().trim()) ||
            p.codigo.includes(busqueda.trim())
    );

    // --- API 1 + API 2: Buscar código externo en Open Food Facts y generar QR ---
    const buscarEnApiGlobal = async () => {
        const codigoLimpio = busqueda.trim().replace(/[^0-9]/g, '');
        if (!codigoLimpio) {
            Alert.alert('Código requerido', 'Escribe un código de barras numérico en el buscador para consultarlo en la API global.');
            return;
        }

        setBuscandoApi(true);
        try {
            const respuesta = await fetch(`https://world.openfoodfacts.org/api/v0/product/${codigoLimpio}.json`);
            const datos = await respuesta.json();

            if (datos.status === 1) {
                const prod = datos.product;
                setProductoExterno({
                    codigo: codigoLimpio,
                    nombre: prod.product_name || 'Producto sin nombre',
                    marca: prod.brands || 'Genérico',
                    foto: prod.image_front_url || 'https://via.placeholder.com/150',
                });
            } else {
                setProductoExterno(null);
                Alert.alert('Sin resultados', 'No se encontró ese código de barras en Open Food Facts.');
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error de red', 'No se pudo conectar con la API de catálogo.');
        } finally {
            setBuscandoApi(false);
        }
    };

    // --- API 3 (Tendero): Tipo de Cambio USD/MXN ---
    const consultarPrecioDolar = async () => {
        try {
            const respuesta = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
            const datos = await respuesta.json();
            Alert.alert(
                'Tipo de Cambio Vigente (API 3)',
                `💵 1 USD = $${datos.rates.MXN} MXN\n\nReferencia para ajuste de precios de mercancía importada.`
            );
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'No se pudo consultar la cotización del dólar.');
        }
    };

    // --- NUBE 2 (Tendero): Subir foto a Cloudinary ---
    const seleccionarYSubirFoto = async () => {
        const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permiso.granted) {
            Alert.alert('Permiso requerido', 'Activa el acceso a la galería para subir la foto del producto.');
            return;
        }

        const resultado = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.6,
            base64: true,
        });

        if (resultado.canceled || !resultado.assets[0].base64) return;

        setSubiendoFoto(true);
        try {
            const base64Img = `data:image/jpeg;base64,${resultado.assets[0].base64}`;
            const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file: base64Img,
                    upload_preset: CLOUDINARY_UPLOAD_PRESET,
                }),
            });
            const data = await res.json();

            if (data.secure_url) {
                setFotoNubeUrl(data.secure_url);
                Alert.alert('Imagen en la nube', 'Fotografía subida correctamente a Cloudinary.');
            } else {
                Alert.alert('Error', data.error?.message || 'No se pudo subir la imagen.');
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error de red', 'Fallo la conexión con Cloudinary.');
        } finally {
            setSubiendoFoto(false);
        }
    };

    // --- Tendero: Guardar nuevo producto en el catálogo de la tienda ---
    const guardarNuevoProducto = () => {
        if (!nuevoNombre.trim() || !nuevoPrecio.trim()) {
            Alert.alert('Campos incompletos', 'Ingresa al menos el nombre y el precio del producto.');
            return;
        }
        const nuevoItem: ProductoTienda = {
            id: Date.now().toString(),
            codigo: nuevoCodigo.trim() || '7500000000000',
            nombre: nuevoNombre.trim(),
            marca: 'Tienda Local',
            precio: parseFloat(nuevoPrecio) || 0,
            stock: 10,
            imagen: fotoNubeUrl || 'https://cdn-icons-png.flaticon.com/512/3081/3081986.png',
        };
        setProductos([nuevoItem, ...productos]);
        setNuevoNombre('');
        setNuevoPrecio('');
        setNuevoCodigo('');
        setFotoNubeUrl(null);
        setMostrarFormNuevo(false);
        Alert.alert('Producto publicado', `"${nuevoItem.nombre}" ya está visible para los clientes.`);
    };

    // --- Tendero: Ajustar stock ---
    const cambiarStock = (id: string, delta: number) => {
        setProductos((prev) =>
            prev.map((p) => (p.id === id ? { ...p, stock: Math.max(0, p.stock + delta) } : p))
        );
    };

    // --- Cliente: Agregar producto a lista de compras ---
    const agregarAlCarrito = (producto: ProductoTienda) => {
        if (producto.stock <= 0) {
            Alert.alert('Agotado', 'Este producto no tiene existencias en este momento.');
            return;
        }
        setCarrito((prev) => {
            const existe = prev.find((item) => item.producto.id === producto.id);
            if (existe) {
                return prev.map((item) =>
                    item.producto.id === producto.id ? { ...item, cantidad: item.cantidad + 1 } : item
                );
            }
            return [...prev, { producto, cantidad: 1 }];
        });
    };

    const totalCarrito = carrito.reduce((acc, item) => acc + item.producto.precio * item.cantidad, 0);

    const cerrarSesion = async () => {
        await supabase.auth.signOut();
        router.replace('/');
    };

    if (cargandoPerfil) {
        return (
            <View style={styles.centrado}>
                <ActivityIndicator size="large" color="#1E40AF" />
                <Text style={{ marginTop: 10, color: '#64748B' }}>Cargando tienda...</Text>
            </View>
        );
    }

    const esTendero = perfilUsuario === 'Tendero';

    return (
        <View style={styles.pantalla}>
            {/* BARRA SUPERIOR TIPO TIENDA */}
            <View style={[styles.header, { backgroundColor: esTendero ? '#4C1D95' : '#1E3A8A' }]}>
                <View>
                    <Text style={styles.headerApp}>StockVecino</Text>
                    <Text style={styles.headerSaludo}>
                        {esTendero ? `🏪 Tendero: ${nombreUsuario}` : `🛒 Hola, ${nombreUsuario}`}
                    </Text>
                </View>
                <TouchableOpacity style={styles.btnSalir} onPress={cerrarSesion}>
                    <Text style={styles.btnSalirTexto}>Salir</Text>
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.contenido}>
                {/* BARRA DE BÚSQUEDA */}
                <View style={styles.buscadorBox}>
                    <TextInput
                        style={styles.buscadorInput}
                        placeholder="Buscar producto o código de barras..."
                        placeholderTextColor="#94A3B8"
                        value={busqueda}
                        onChangeText={(txt) => {
                            setBusqueda(txt);
                            if (!txt) setProductoExterno(null);
                        }}
                    />
                    <TouchableOpacity style={styles.btnApiBuscar} onPress={buscarEnApiGlobal}>
                        <Text style={styles.btnApiTexto}>API</Text>
                    </TouchableOpacity>
                </View>

                {/* HERRAMIENTAS RÁPIDAS DEL TENDERO */}
                {esTendero && (
                    <View style={styles.herramientasRow}>
                        <TouchableOpacity
                            style={[styles.btnHerramienta, { backgroundColor: '#7C3AED' }]}
                            onPress={() => setMostrarFormNuevo(!mostrarFormNuevo)}
                        >
                            <Text style={styles.btnHerramientaTexto}>
                                {mostrarFormNuevo ? '✕ Cerrar' : '+ Nuevo Producto'}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.btnHerramienta, { backgroundColor: '#059669' }]}
                            onPress={consultarPrecioDolar}
                        >
                            <Text style={styles.btnHerramientaTexto}>💵 Dólar Hoy (API)</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* FORMULARIO ALTA DE PRODUCTO CON CLOUDINARY (SOLO TENDERO) */}
                {esTendero && mostrarFormNuevo && (
                    <View style={styles.cardFormulario}>
                        <Text style={styles.seccionTitulo}>Agregar Producto al Catálogo</Text>
                        <TextInput
                            style={styles.inputForm}
                            placeholder="Nombre del producto (Ej. Galletas Marías)"
                            value={nuevoNombre}
                            onChangeText={setNuevoNombre}
                        />
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                            <TextInput
                                style={[styles.inputForm, { flex: 1 }]}
                                placeholder="Precio ($ MXN)"
                                keyboardType="numeric"
                                value={nuevoPrecio}
                                onChangeText={setNuevoPrecio}
                            />
                            <TextInput
                                style={[styles.inputForm, { flex: 1 }]}
                                placeholder="Código barras"
                                keyboardType="numeric"
                                value={nuevoCodigo}
                                onChangeText={setNuevoCodigo}
                            />
                        </View>

                        <TouchableOpacity
                            style={styles.btnCloudinary}
                            onPress={seleccionarYSubirFoto}
                            disabled={subiendoFoto}
                        >
                            <Text style={styles.btnCloudinaryTexto}>
                                {subiendoFoto
                                    ? 'Subiendo foto a Cloudinary...'
                                    : fotoNubeUrl
                                    ? '✅ Foto lista en Cloudinary (Cambiar)'
                                    : '☁️ Subir Foto desde Galería (Cloudinary)'}
                            </Text>
                        </TouchableOpacity>

                        {fotoNubeUrl && (
                            <Image source={{ uri: fotoNubeUrl }} style={styles.previewFoto} />
                        )}

                        <TouchableOpacity style={styles.btnGuardarProd} onPress={guardarNuevoProducto}>
                            <Text style={styles.btnGuardarProdTexto}>Publicar en Tienda</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* RESULTADO DE BÚSQUEDA EN API GLOBAL (OPEN FOOD FACTS + QR SERVER) */}
                {buscandoApi && <ActivityIndicator size="small" color="#1E40AF" style={{ marginVertical: 10 }} />}
                {productoExterno && (
                    <View style={styles.cardApiExterna}>
                        <Text style={styles.badgeApi}>Resultado Catálogo Global (API 1 + QR API 2)</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                            <Image source={{ uri: productoExterno.foto }} style={styles.imgProducto} />
                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={styles.prodNombre}>{productoExterno.nombre}</Text>
                                <Text style={styles.prodMarca}>Marca: {productoExterno.marca}</Text>
                                <Text style={styles.prodCodigo}>Código: {productoExterno.codigo}</Text>
                            </View>
                            <Image
                                source={{
                                    uri: `https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${productoExterno.codigo}`,
                                }}
                                style={{ width: 65, height: 65 }}
                            />
                        </View>
                    </View>
                )}

                {/* RESUMEN DE LISTA DE MANDADO (SOLO CLIENTE) */}
                {!esTendero && carrito.length > 0 && (
                    <View style={styles.cardCarrito}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Text style={styles.carritoTitulo}>
                                📝 Mi Lista ({carrito.reduce((s, i) => s + i.cantidad, 0)} art.)
                            </Text>
                            <Text style={styles.carritoTotal}>Total: ${totalCarrito.toFixed(2)} MXN</Text>
                        </View>
                        {carrito.map((item) => (
                            <Text key={item.producto.id} style={styles.carritoItem}>
                                • {item.cantidad}x {item.producto.nombre} — ${(item.producto.precio * item.cantidad).toFixed(2)}
                            </Text>
                        ))}
                        <TouchableOpacity onPress={() => setCarrito([])} style={{ marginTop: 8 }}>
                            <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '600' }}>Vaciar lista</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* LISTADO VISUAL DE PRODUCTOS DE LA TIENDA */}
                <Text style={styles.seccionTitulo}>
                    {esTendero ? 'Inventario de la Tienda' : 'Productos Disponibles'}
                </Text>

                {productosFiltrados.map((prod) => (
                    <View key={prod.id} style={styles.cardProducto}>
                        <Image source={{ uri: prod.imagen }} style={styles.imgProducto} />

                        <View style={styles.infoProducto}>
                            <Text style={styles.prodNombre}>{prod.nombre}</Text>
                            <Text style={styles.prodMarca}>{prod.marca} • #{prod.codigo.slice(-6)}</Text>
                            <Text style={styles.prodPrecio}>${prod.precio.toFixed(2)} MXN</Text>
                            <Text style={[styles.prodStock, { color: prod.stock > 0 ? '#059669' : '#DC2626' }]}>
                                {prod.stock > 0 ? `Disponibles: ${prod.stock} pzas` : 'Agotado'}
                            </Text>
                        </View>

                        {/* ACCIÓN SEGÚN ROL */}
                        {esTendero ? (
                            <View style={styles.controlesStock}>
                                <TouchableOpacity
                                    style={styles.btnStock}
                                    onPress={() => cambiarStock(prod.id, -1)}
                                >
                                    <Text style={styles.btnStockTexto}>-</Text>
                                </TouchableOpacity>
                                <Text style={styles.stockNumero}>{prod.stock}</Text>
                                <TouchableOpacity
                                    style={styles.btnStock}
                                    onPress={() => cambiarStock(prod.id, 1)}
                                >
                                    <Text style={styles.btnStockTexto}>+</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity
                                style={[
                                    styles.btnAgregar,
                                    { backgroundColor: prod.stock > 0 ? '#1D4ED8' : '#94A3B8' },
                                ]}
                                onPress={() => agregarAlCarrito(prod)}
                            >
                                <Text style={styles.btnAgregarTexto}>+ Lista</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                ))}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: '#F1F5F9' },
    centrado: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
    header: {
        paddingTop: 48,
        paddingBottom: 18,
        paddingHorizontal: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerApp: { color: '#FFFFFF', fontSize: 22, fontWeight: 'bold' },
    headerSaludo: { color: '#E2E8F0', fontSize: 13, marginTop: 2 },
    btnSalir: {
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 8,
    },
    btnSalirTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
    contenido: { padding: 16, paddingBottom: 40 },
    buscadorBox: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        padding: 6,
        marginBottom: 14,
        elevation: 2,
    },
    buscadorInput: { flex: 1, paddingHorizontal: 12, fontSize: 15, color: '#0F172A' },
    btnApiBuscar: {
        backgroundColor: '#1E40AF',
        justifyContent: 'center',
        paddingHorizontal: 16,
        borderRadius: 8,
    },
    btnApiTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
    herramientasRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
    btnHerramienta: { flex: 1, paddingVertical: 11, borderRadius: 9, alignItems: 'center' },
    btnHerramientaTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
    seccionTitulo: { fontSize: 17, fontWeight: 'bold', color: '#1E293B', marginBottom: 10, marginTop: 4 },
    cardProducto: {
        flexDirection: 'row',
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
        alignItems: 'center',
        elevation: 2,
    },
    imgProducto: { width: 64, height: 64, borderRadius: 8, resizeMode: 'contain', backgroundColor: '#F8FAFC' },
    infoProducto: { flex: 1, marginLeft: 12 },
    prodNombre: { fontSize: 15, fontWeight: 'bold', color: '#0F172A' },
    prodMarca: { fontSize: 12, color: '#64748B', marginTop: 2 },
    prodCodigo: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
    prodPrecio: { fontSize: 16, fontWeight: 'bold', color: '#1E40AF', marginTop: 4 },
    prodStock: { fontSize: 12, fontWeight: '600', marginTop: 2 },
    btnAgregar: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8 },
    btnAgregarTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 13 },
    controlesStock: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    btnStock: {
        backgroundColor: '#E2E8F0',
        width: 30,
        height: 30,
        borderRadius: 6,
        justifyContent: 'center',
        alignItems: 'center',
    },
    btnStockTexto: { fontSize: 18, fontWeight: 'bold', color: '#1E293B' },
    stockNumero: { fontSize: 15, fontWeight: 'bold', color: '#0F172A', minWidth: 20, textAlign: 'center' },
    cardCarrito: {
        backgroundColor: '#EFF6FF',
        borderColor: '#BFDBFE',
        borderWidth: 1,
        borderRadius: 12,
        padding: 14,
        marginBottom: 14,
    },
    carritoTitulo: { fontSize: 15, fontWeight: 'bold', color: '#1E3A8A' },
    carritoTotal: { fontSize: 16, fontWeight: 'bold', color: '#059669' },
    carritoItem: { fontSize: 13, color: '#334155', marginTop: 4 },
    cardApiExterna: {
        backgroundColor: '#FFFFFF',
        borderColor: '#93C5FD',
        borderWidth: 1.5,
        borderRadius: 12,
        padding: 12,
        marginBottom: 14,
    },
    badgeApi: { fontSize: 11, fontWeight: 'bold', color: '#1D4ED8' },
    cardFormulario: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 14,
        marginBottom: 14,
        elevation: 2,
    },
    inputForm: {
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 8,
        padding: 10,
        marginBottom: 10,
        fontSize: 14,
        backgroundColor: '#F8FAFC',
    },
    btnCloudinary: {
        backgroundColor: '#F3E8FF',
        borderColor: '#A855F7',
        borderWidth: 1,
        padding: 11,
        borderRadius: 8,
        alignItems: 'center',
        marginBottom: 10,
    },
    btnCloudinaryTexto: { color: '#6B21A8', fontWeight: 'bold', fontSize: 13 },
    previewFoto: { width: 90, height: 90, alignSelf: 'center', borderRadius: 8, marginBottom: 10 },
    btnGuardarProd: { backgroundColor: '#4C1D95', padding: 12, borderRadius: 8, alignItems: 'center' },
    btnGuardarProdTexto: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },
});