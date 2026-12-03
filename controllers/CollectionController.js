import { Post } from '../models/Post.js'
import { Collection } from '../models/Collection.js'
import { Image } from '../models/Image.js'
import { Op } from 'sequelize'

// Crear una coleccion
export async function createCollection(req, res) {
    if (!req.session.user) {
        return res.redirect('/login')
    }

    const { name, description, isPrivate } = req.body

    try {
        await Collection.create({
            name,
            description,
            isPrivate: isPrivate === 'on',
            idUser: req.session.user.userid
        })

        res.redirect('/colecciones')

    } catch (error) {
        console.error(error)
        res.status(500).send('Error al crear la coleccion')
    }
}

// Mostrar las colecciones del usuario
export async function getCollections(req, res) {
    if (!req.session.user) {
        return res.redirect('/login')
    }

    try {
        const collections = await Collection.findAll({
            where: {
                idUser: req.session.user.userid
            }
        })

        res.render('collections', {
            collections
        })

    } catch (error) {
        console.error(error)
        res.status(500).send('Error al obtener las colecciones')
    }
}

//Guardar una publicacion en la coleccion
export async function savePostToCollection(req, res) {
    if (!req.session.user) {
        return res.redirect('/login')
    }

    const postId = Number(req.params.postId)
    const idCollection = Number(req.body.idCollection)
    const idUser = req.session.user.userid

    
    try {
        // Buscar la coleccion del usuario conectado
        const collection = await Collection.findOne({
            where: {
                id: idCollection,
                idUser: idUser
            }
        })

        if (!collection) {
            return res.status(404).send('Coleccion no encontrada')
        }

        // Buscar la publicacion
        const post = await Post.findByPk(postId)

        if (!post || post.estadoPublicacion !== 'activa') {
            return res.status(404).send('Publicacion no disponible')
        }
        // Guardar publicacion en la coleccion
        await collection.addPost(post)

        res.redirect(`/post/${postId}`)

    } catch (error) {
        console.error(error)
        res.status(500).send('Error al guardar la publicacion')
    }
}


export async function getCollectionById(req, res) {
    if (!req.session.user) {
        return res.redirect('/login')
    }

    const idCollection = Number(req.params.id)
    const idUser = req.session.user.userid

    if (!Number.isInteger(idCollection) || idCollection <= 0) {
        return res.status(400).send('ID de coleccion invalido')
    }

    try {
        // Buscar una coleccion propia o publica
        const collection = await Collection.findOne({
            where: {
                id: idCollection,
                [Op.or]: [
                    { idUser: idUser },
                    { isPrivate: false }
                ]
            },
            include: [
                {
                    model: Post,
                    where: {
                        estadoPublicacion: 'activa'
                    },
                    required: false,
                    through: { attributes: [] },
                    include: [
                        {
                            model: Image
                        }
                    ]
                }
            ]
        })

        if (!collection) {
            return res.status(404).send('Coleccion no encontrada')
        }

        // Verificar si el usuario es el propietario
        const esPropietario = collection.idUser === idUser

        res.render('CollectionDetail', {
            collection,
            esPropietario
        })

    } catch (error) {
        console.error(error)
        res.status(500).send('Error al obtener la coleccion')
    }
}


//Quitar una publicacion de la coleccion
export async function removePostFromCollection(req, res) {
    if (!req.session.user) {
        return res.redirect('/login')
    }

    const idCollection = Number(req.params.id)
    const postId = Number(req.params.postId)
    const idUser = req.session.user.userid

    if (!Number.isInteger(idCollection) || idCollection <= 0 ||
        !Number.isInteger(postId) || postId <= 0) {
        return res.status(400).send('ID invalido')
    }

    try {
        // Verificar que la coleccion pertenezca al usuario
        const collection = await Collection.findOne({
            where: {
                id: idCollection,
                idUser: idUser
            }
        })

        if (!collection) {
            return res.status(404).send('Coleccion no encontrada')
        }

        // Buscar la publicacion
        const post = await Post.findByPk(postId)

        if (!post) {
            return res.status(404).send('Publicacion no encontrada')
        }

        // Eliminar la relacion en SavedPosts
        await collection.removePost(post)

        // Volver al detalle de la coleccion
        res.redirect(`/colecciones/${idCollection}`)

    } catch (error) {
        console.error(error)
        res.status(500).send('Error al quitar la publicacion')
    }
}


