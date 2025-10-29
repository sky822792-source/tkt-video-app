import { 
  doc, 
  getDoc, 
  updateDoc, 
  increment,
  collection,
  addDoc
} from 'firebase/firestore';
import { db, USE_FAKE_MODE, localStore } from '../config/firebase';

// 获取用户积分
export const getUserPoints = async (userId) => {
  try {
    if (USE_FAKE_MODE) {
      const user = localStore.users[userId] || localStore.currentUser;
      const points = user?.points ?? 100;
      return { success: true, points };
    }
    const userDoc = await getDoc(doc(db, 'users', userId));
    if (!userDoc.exists()) {
      return { success: false, error: '用户不存在' };
    }
    
    const userData = userDoc.data();
    return { success: true, points: userData.points };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

// 检查用户是否有足够积分观看视频
export const checkPointsForVideo = async (userId, videoId) => {
  try {
    if (USE_FAKE_MODE) {
      const video = localStore.videos.find(v => v.id === videoId);
      if (!video) {
        return { success: false, error: '视频不存在' };
      }
      const requiredPoints = video.pointsCost || 0;
      const user = localStore.users[userId] || localStore.currentUser;
      const userPoints = user?.points ?? 100;
      const watchedSet = localStore.watched[userId];
      const alreadyWatched = watchedSet && watchedSet.has(videoId);
      if (alreadyWatched) {
        return { success: true, requiredPoints: 0, alreadyWatched: true };
      }
      if (userPoints < requiredPoints) {
        return { success: false, error: `积分不足，观看此视频需要${requiredPoints}积分，您当前有${userPoints}积分` };
      }
      return { success: true, requiredPoints, alreadyWatched: false };
    }
    // 获取视频信息
    const videoDoc = await getDoc(doc(db, 'videos', videoId));
    if (!videoDoc.exists()) {
      return { success: false, error: '视频不存在' };
    }
    
    const videoData = videoDoc.data();
    const requiredPoints = videoData.pointsCost || 0;
    
    // 获取用户积分
    const userPointsResult = await getUserPoints(userId);
    if (!userPointsResult.success) {
      return userPointsResult;
    }
    
    const userPoints = userPointsResult.points;
    
    // 检查积分是否足够
    if (userPoints < requiredPoints) {
      return { 
        success: false, 
        error: `积分不足，观看此视频需要${requiredPoints}积分，您当前有${userPoints}积分` 
      };
    }
    
    return { success: true, requiredPoints };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

// 扣除用户积分
export const deductPoints = async (userId, points, videoId) => {
  try {
    if (USE_FAKE_MODE) {
      const user = localStore.users[userId] || localStore.currentUser;
      const current = user?.points ?? 100;
      // 若已观看则不扣分
      if (!localStore.watched[userId]) localStore.watched[userId] = new Set();
      const watchedSet = localStore.watched[userId];
      if (watchedSet.has(videoId)) {
        return { success: true };
      }
      const next = Math.max(0, current - points);
      if (user) user.points = next; else localStore.currentUser = { ...localStore.currentUser, points: next };
      watchedSet.add(videoId);
      return { success: true };
    }
    // 更新用户积分
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      points: increment(-points)
    });
    
    // 记录积分消费历史
    await addDoc(collection(db, 'pointsHistory'), {
      userId,
      videoId,
      points: -points,
      type: 'deduct',
      description: `观看视频消费${points}积分`,
      timestamp: new Date().toISOString()
    });
    
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

// 为用户充值积分（管理员功能）
export const addPoints = async (userId, points, adminId) => {
  try {
    if (USE_FAKE_MODE) {
      const user = localStore.users[userId] || localStore.currentUser;
      const current = user?.points ?? 100;
      const next = current + points;
      if (user) user.points = next; else localStore.currentUser = { ...localStore.currentUser, points: next };
      return { success: true };
    }
    // 更新用户积分
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      points: increment(points)
    });
    
    // 记录积分充值历史
    await addDoc(collection(db, 'pointsHistory'), {
      userId,
      adminId,
      points: points,
      type: 'add',
      description: `管理员充值${points}积分`,
      timestamp: new Date().toISOString()
    });
    
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
};