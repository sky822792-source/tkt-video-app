import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import { 
  doc, 
  setDoc, 
  getDoc, 
  updateDoc 
} from 'firebase/firestore';
import { auth, db, USE_FAKE_MODE, localStore } from '../config/firebase';

// 将用户名转换为合成邮箱，便于使用Firebase Auth
const usernameToEmail = (username) => `${username}@tkt.local`;

// 用户注册（用户名 + 激活码），内部使用合成邮箱进行Firebase认证
export const registerUser = async (username, password, activationCode) => {
  try {
    if (USE_FAKE_MODE) {
      if (!username || !password || !activationCode) {
        return { success: false, error: '请填写完整信息' };
      }
      const uid = `local-${Date.now()}`;
      const userData = {
        uid,
        username,
        email: `${username}@tkt.local`,
        isActive: true,
        points: 100,
        createdAt: new Date().toISOString(),
        role: 'user',
        activationCode
      };
      localStore.users[uid] = userData;
      return { success: true, user: userData };
    }
    if (!activationCode) {
      return { success: false, error: '缺少激活码' };
    }

    const email = usernameToEmail(username);
    // 创建用户认证（使用合成邮箱）
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    // 在Firestore中创建用户文档
    await setDoc(doc(db, 'users', user.uid), {
      username,
      email,
      isActive: false, // 默认未激活
      points: 0, // 初始积分为0
      createdAt: new Date().toISOString(),
      role: 'user', // 默认角色为普通用户
      activationCode
    });
    
    return { success: true, user };
  } catch (error) {
    // 友好提示用户名已存在（邮箱已被占用）
    if (String(error?.message || '').includes('email-already-in-use')) {
      return { success: false, error: '用户名已存在' };
    }
    return { success: false, error: error.message };
  }
};

// 用户登录（支持用户名或邮箱）
export const loginUser = async (account, password) => {
  try {
    if (USE_FAKE_MODE) {
      if (!account || !password) {
        return { success: false, error: '请输入账号和密码' };
      }
      // 本地模式：提供管理员预览入口（账号为 admin 即登录为管理员）
      if ((account || '').toLowerCase() === 'admin') {
        const uid = 'local-admin';
        const data = localStore.users[uid] || {
          uid,
          username: 'admin',
          email: 'admin@tkt.local',
          isActive: true,
          points: 1000,
          createdAt: new Date().toISOString(),
          role: 'admin'
        };
        // 确保本地存储中存在管理员用户
        localStore.users[uid] = data;
        localStore.currentUser = data;
        return { success: true, user: data };
      }
      // 简单规则：若不存在则创建一个本地用户
      const existingEntry = Object.values(localStore.users).find(u => u.username === account || u.email === account);
      const userData = existingEntry || (() => {
        const uid = `local-${Date.now()}`;
        const data = {
          uid,
          username: account,
          email: `${account}@tkt.local`,
          isActive: true,
          points: 100,
          createdAt: new Date().toISOString(),
          role: 'user'
        };
        localStore.users[uid] = data;
        return data;
      })();
      localStore.currentUser = userData;
      return { success: true, user: userData };
    }
    const email = account.includes('@') ? account : usernameToEmail(account);
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    // 检查用户是否已激活
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    const userData = userDoc.data();
    
    if (!userData.isActive) {
      await signOut(auth);
      return { success: false, error: '账号尚未激活，请联系管理员审核' };
    }
    
    return { success: true, user: { ...userData, uid: user.uid } };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

// 用户登出
export const logoutUser = async () => {
  try {
    if (USE_FAKE_MODE) {
      localStore.currentUser = null;
      return { success: true };
    }
    await signOut(auth);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

// 获取当前用户信息
export const getCurrentUser = async () => {
  try {
    if (USE_FAKE_MODE) {
      if (!localStore.currentUser) return { success: false, error: '用户未登录' };
      return { success: true, user: localStore.currentUser };
    }
    const user = auth.currentUser;
    if (!user) return { success: false, error: '用户未登录' };
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    const userData = userDoc.data();
    return { success: true, user: { ...userData, uid: user.uid } };
  } catch (error) {
    return { success: false, error: error.message };
  }
};