import { Model } from 'sequelize'
import { User } from '../models/User.js'
import { Follow } from '../models/Follow.js'
import { Collection } from '../models/Collection.js'
import { createNotification } from './NotificationController.js'
import { Op } from 'sequelize'
import bcrypt from 'bcrypt'




///////////////////////////////////////////////////////////////////////////////////////////////////////////


// GET /usuario/:userId — perfil de un usuario
export async function getUserById(req, res) {
    const userId = Number(req.params.userId)
    try {
        const user = await User.findOne({
            where: { userid: userId },
            attributes: { exclude: ['password', 'email'] },
            include: [
                {
                    model: User,
                    as: 'Followers',
                    attributes: ['userid', 'fullName', 'avatar'],
                    through: { attributes: [] }
                },
                {
                    model: User,
                    as: 'Following',
                    attributes: ['userid', 'fullName', 'avatar'],
                    through: { attributes: [] }
                }
            ]
        })
        if (!user) {
            return res.status(404).render('error', { msg: 'Usuario no encontrado' })
        }
        // Obtener las colecciones publicas del usuario
        const publicCollections = await Collection.findAll({
            where: {
                idUser: userId,
                isPrivate: false
            }
        })

        res.render('profile', {
            user,
            sessionUser: req.session.user || null,
            followers: user.Followers,
            following: user.Following,
            publicCollections
        })
    } catch (error) {
        console.error('Error al obtener el usuario:', error)
        res.status(500).render('error', { msg: 'Error interno al obtener el usuario' })
    }
}

//Esta funcion ya esta deprecada(esta en AuthController) pero la dejo por si las dudas.
// POST /usuario/registro — crear nuevo usuario (registro)
export async function createUser(req, res) {
    try {
        const { fullName, email, password, birthDate } = req.body

        // Validaciones basicas
        if (!fullName || !email || !password) {
            return res.status(400).render('signin', {
                error: 'Nombre, email y contraseña son obligatorios'
            })
        }

        // Verificar si el email ya existe
        const existing = await User.findOne({ where: { email } })
        if (existing) {
            return res.status(400).render('signin', {
                error: 'Ya existe una cuenta con ese email'
            })
        }

        // Hashear la contraseña antes de guardar
        const hashedPassword = await bcrypt.hash(password, 10)

        await User.create({
            fullName,
            email,
            password: hashedPassword,
            birthDate: birthDate || null
        })

        // Redirigir al login tras registro exitoso
        res.redirect('/login')
    } catch (error) {
        console.error('Error al crear el usuario:', error)
        res.status(500).render('error', { msg: 'Error al registrar el usuario' })
    }
}



// GET /usuario/:userId/editar — mostrar formulario de edición
export async function getEditUser(req, res) {
    const userId = Number(req.params.userId)
    try {
        // Solo el propio usuario puede editar su perfil
        if (req.session.user?.userid !== userId) {
            return res.status(403).render('error', { msg: 'No tenes permiso para editar este perfil' })
        }
        const user = await User.findByPk(userId, {
            attributes: { exclude: ['password'] }
        })
        if (!user) {
            return res.status(404).render('error', { msg: 'Usuario no encontrado' })
        }
        res.render('editProfile', { user })
    } catch (error) {
        console.error('Error al obtener el usuario para edición:', error)
        res.status(500).render('error', { msg: 'Error interno' })
    }
}

// POST /usuario/:userId/editar — guardar cambios del perfil
export async function updateUser(req, res) {
    const userId = Number(req.params.userId)

    try {
        // Solo el dueño puede editar su perfil
        if (req.session.user?.userid !== userId) {
            return res.status(403).render('error', {
                msg: 'No tenés permiso para editar este perfil'
            })
        }

        const { fullName, birthDate, avatar } = req.body

        if (!fullName || !fullName.trim()) {
            return res.status(400).render('error', {
                msg: 'El nombre es obligatorio'
            })
        }

        const user = await User.findByPk(userId)

        // Actualizar datos
        user.fullName = fullName.trim()
        user.birthDate = birthDate || null

        // Actualizar avatar solamente si se selecciono uno nuevo
        if (avatar) {
            // Validar que sea una imagen Base64 admitida
            const formatoValido = /^data:image\/(jpeg|png|webp);base64,/.test(avatar)

            if (!formatoValido) {
                return res.status(400).render('error', {
                    msg: 'Formato de imagen no permitido'
                })
            }

            const imagenBase64 = avatar.split(',')[1]

            if (Buffer.from(imagenBase64, 'base64').length > 2 * 1024 * 1024) {
                return res.status(400).render('error', {
                    msg: 'La imagen no puede superar los 2 MB'
                })
            }

            user.avatar = avatar
        }

        await user.save()

        // Actualizar datos de la sesion
        req.session.user.fullName = user.fullName
        req.session.user.avatar = user.avatar

        res.redirect(`/usuario/${userId}`)

    } catch (error) {
        console.error('Error al actualizar el usuario:', error)

        res.status(500).render('error', {
            msg: 'Error al actualizar el usuario'
        })
    }
}


export async function followUser(req, res) {
    if (!req.session.user) {
        return res.redirect('/login')
    }
    const followerId = req.session.user.userid
    const followingId = Number(req.params.userId)
    try {
        //evitar seguirse a si mismo
        if (followingId === followerId) {
            return res.redirect('/post')
        }

        // Buscar o crear seguimiento
        const [follow, created] = await Follow.findOrCreate({
            where: {
                followerId,
                followingId
            }
        })

        // Notificar solamente si se creo un seguimiento
        if (created) {
            await createNotification(
                'follow',
                followerId,
                followingId
            )
        }


        res.redirect('/post')
    } catch (error) {
        console.error('Error al seguir al usuario:', error)
        res.status(500).render('error', { msg: 'Error al seguir al usuario' })
    }
}


// POST /usuario/:userId/dejar-seguir
export async function unfollowUser(req, res) {
    if (!req.session.user) {
        return res.redirect('/login')
    }

    const followerId = req.session.user.userid
    const followingId = Number(req.params.userId)

    try {
        await Follow.destroy({
            where: {
                followerId,
                followingId
            }
        })

        res.redirect('/post')

    } catch (error) {
        console.error('Error al dejar de seguir:', error)
        res.status(500).render('error', {
            msg: 'Error al dejar de seguir al usuario'
        })
    }
}



export async function searchUsers(req, res) {
    const termino = req.query.termino || ''
    // if (!termino.trim()) {
    //     return res.render('searchUsers', {
    //         users: [],
    //         termino
    //     })
    // }

    try {
        const users = await User.findAll({
            where: {
                fullName: {
                    [Op.iLike]: `%${termino}%`
                }
            },
            attributes: ['userid', 'fullName', 'avatar']
        })

        res.render('searchUsers', {
            users,
            termino
        })

    } catch (error) {
        console.error(error)
        res.status(500).send('Error al buscar usuarios')
    }
}
