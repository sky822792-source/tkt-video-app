import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  FlatList, 
  TouchableOpacity, 
  Alert,
  ActivityIndicator,
  TextInput,
  Modal,
  Platform,
  ScrollView
} from 'react-native';
import { 
  collection, 
  getDocs, 
  doc, 
  updateDoc, 
  query, 
  where, 
  orderBy 
} from 'firebase/firestore';
import { addDoc } from 'firebase/firestore';
import { deleteDoc } from 'firebase/firestore';
import { db, USE_FAKE_MODE, localStore } from '../config/firebase';
import { getCurrentUser, logoutUser } from '../services/authService';
import { addPoints } from '../services/pointsService';
import { MaterialIcons } from '@expo/vector-icons';

const AdminScreen = ({ navigation }) => {
  const [users, setUsers] = useState([]);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [adminData, setAdminData] = useState(null);
  const [activeTab, setActiveTab] = useState('pending');
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [pointsToAdd, setPointsToAdd] = useState('');
  const [videos, setVideos] = useState([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [importText, setImportText] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [fieldMap, setFieldMap] = useState({
    titleKey: 'title',
    descKey: 'description',
    pointsKey: 'pointsCost',
    thumbKey: 'thumbnailUrl',
    urlKey: 'sourceUrl',
    hotKey: 'isHot',
    categoryKey: 'category'
  });
  const [defaultPoints, setDefaultPoints] = useState('');
  const [defaultThumbnail, setDefaultThumbnail] = useState('');
  const [defaultIsHot, setDefaultIsHot] = useState(false);
  const [defaultCategory, setDefaultCategory] = useState('');
  const [precheckResult, setPrecheckResult] = useState(null);
  const [readyItems, setReadyItems] = useState([]);
  const [importLogs, setImportLogs] = useState([]);

  useEffect(() => {
    checkAdminStatus();
    loadUsers();
    
    // 添加导航监听器，每次进入页面时刷新数据
    const unsubscribe = navigation.addListener('focus', () => {
      loadUsers();
      loadVideos();
    });

    return unsubscribe;
  }, [navigation]);

  const checkAdminStatus = async () => {
    try {
      const userResult = await getCurrentUser();
      if (userResult.success) {
        if (userResult.user.role !== 'admin') {
          Alert.alert('权限错误', '您没有管理员权限');
          navigation.replace('Home');
          return;
        }
        setAdminData(userResult.user);
      } else {
        Alert.alert('会话过期', '请重新登录');
        navigation.replace('Login');
      }
    } catch (error) {
      console.error('检查管理员状态错误:', error);
      Alert.alert('错误', '无法验证管理员权限');
      navigation.replace('Login');
    }
  };

  const loadUsers = async () => {
    try {
      setLoading(true);
      if (USE_FAKE_MODE) {
        // 本地模式：从 localStore 读取用户并适配 id 字段
        const allUsers = Object.values(localStore.users || {}).map(u => ({ id: u.uid, ...u }));
        const pendingUsersList = allUsers.filter(u => !u.isActive);
        setUsers(allUsers);
        setPendingUsers(pendingUsersList);
      } else {
        // 云端模式：从 Firestore 读取用户
        const usersQuery = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(usersQuery);
        const usersList = [];
        const pendingUsersList = [];
        querySnapshot.forEach((doc) => {
          const userData = {
            id: doc.id,
            ...doc.data()
          };
          usersList.push(userData);
          if (!userData.isActive) {
            pendingUsersList.push(userData);
          }
        });
        setUsers(usersList);
        setPendingUsers(pendingUsersList);
      }
    } catch (error) {
      console.error('加载用户错误:', error);
      Alert.alert('错误', '无法加载用户列表');
    } finally {
      setLoading(false);
    }
  };

  const loadVideos = async () => {
    try {
      setVideosLoading(true);
      if (USE_FAKE_MODE) {
        setVideos(localStore.videos);
        return;
      }
      const videosQuery = query(collection(db, 'videos'), orderBy('createdAt', 'desc'));
      const querySnapshot = await getDocs(videosQuery);
      const list = [];
      querySnapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() });
      });
      setVideos(list);
    } catch (error) {
      console.error('加载视频错误:', error);
      Alert.alert('错误', '无法加载视频库');
    } finally {
      setVideosLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
      navigation.replace('Login');
    } catch (error) {
      Alert.alert('错误', '登出失败');
    }
  };

  const handleApproveUser = async (userId) => {
    try {
      await updateDoc(doc(db, 'users', userId), {
        isActive: true
      });
      
      Alert.alert('成功', '用户已激活');
      loadUsers(); // 重新加载用户列表
    } catch (error) {
      console.error('激活用户错误:', error);
      Alert.alert('错误', '激活用户失败');
    }
  };

  const handleRejectUser = async (userId) => {
    // 这里可以实现拒绝用户的逻辑，例如删除用户或标记为已拒绝
    Alert.alert(
      '确认拒绝',
      '确定要拒绝此用户的注册申请吗？',
      [
        { text: '取消', style: 'cancel' },
        { 
          text: '确定', 
          style: 'destructive',
          onPress: async () => {
            try {
              await updateDoc(doc(db, 'users', userId), {
                isRejected: true
              });
              
              Alert.alert('成功', '已拒绝用户注册申请');
              loadUsers(); // 重新加载用户列表
            } catch (error) {
              console.error('拒绝用户错误:', error);
              Alert.alert('错误', '拒绝用户失败');
            }
          }
        }
      ]
    );
  };

  const openAddPointsModal = (user) => {
    setSelectedUser(user);
    setPointsToAdd('');
    setModalVisible(true);
  };

  const handleAddPoints = async () => {
    if (!selectedUser) return;
    
    const points = parseInt(pointsToAdd);
    if (isNaN(points) || points <= 0) {
      Alert.alert('错误', '请输入有效的积分数量');
      return;
    }
    
    try {
      const result = await addPoints(selectedUser.id, points, adminData.uid);
      if (result.success) {
        Alert.alert('成功', `已为用户 ${selectedUser.username} 充值 ${points} 积分`);
        setModalVisible(false);
        loadUsers(); // 重新加载用户列表
      } else {
        Alert.alert('错误', result.error);
      }
    } catch (error) {
      console.error('充值积分错误:', error);
      Alert.alert('错误', '充值积分失败');
    }
  };

  const toggleHot = async (video) => {
    try {
      const next = !video.isHot;
      if (USE_FAKE_MODE) {
        const idx = localStore.videos.findIndex(v => v.id === video.id);
        if (idx >= 0) {
          localStore.videos[idx] = { ...localStore.videos[idx], isHot: next };
          setVideos([...localStore.videos]);
        }
        Alert.alert('成功', next ? '已加入热门推荐' : '已取消热门推荐');
        return;
      }
      await updateDoc(doc(db, 'videos', video.id), { isHot: next });
      Alert.alert('成功', next ? '已加入热门推荐' : '已取消热门推荐');
      loadVideos();
    } catch (error) {
      console.error('更新热门标记错误:', error);
      Alert.alert('错误', '更新热门标记失败');
    }
  };

  // 简易 CSV 解析（支持逗号分隔与双引号包裹）
  const parseCSV = (text) => {
    const lines = (text || '').split(/\r?\n/).filter(l => l.trim().length);
    if (lines.length === 0) return [];
    const parseLine = (line) => {
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { // 转义双引号
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          result.push(current);
          current = '';
        } else {
          current += ch;
        }
      }
      result.push(current);
      return result.map(s => s.trim());
    };
    const headers = parseLine(lines[0]);
    const rows = lines.slice(1).map(parseLine);
    return rows.map(cols => {
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = cols[idx]; });
      return obj;
    });
  };

  // Web 端文件选择
  const onWebFileSelect = async (evt) => {
    try {
      const file = evt?.target?.files?.[0];
      if (!file) return;
      setSelectedFileName(file.name);
      const text = await file.text();
      setImportText(text);
      setPrecheckResult(null);
      setReadyItems([]);
      Alert.alert('文件已读取', `文件：${file.name}`);
    } catch (e) {
      Alert.alert('错误', '读取文件失败');
    }
  };

  // 字段映射 + 预检查
  const runPrecheck = () => {
    try {
      let items = null;
      // 优先尝试 JSON
      try {
        const parsed = JSON.parse(importText || '');
        items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.videos) ? parsed.videos : null);
      } catch (e) {
        // 尝试 CSV
        items = parseCSV(importText || '');
      }
      if (!items || items.length === 0) {
        Alert.alert('提示', '未检测到可解析的数据（JSON 数组或 CSV）');
        return;
      }
      const issues = [];
      const normalized = items.map((raw, idx) => {
        const title = raw[fieldMap.titleKey] || raw.title || `未命名视频 ${idx + 1}`;
        const description = raw[fieldMap.descKey] || raw.description || '';
        const url = raw[fieldMap.urlKey] || raw.sourceUrl || raw.videoUrl || raw.url || '';
        const pointsRaw = raw[fieldMap.pointsKey] ?? raw.pointsCost ?? '';
        const pointsCost = Number(pointsRaw || defaultPoints || 0) || 0;
        const thumbnailUrl = raw[fieldMap.thumbKey] || raw.thumbnailUrl || raw.coverUrl || defaultThumbnail || 'https://via.placeholder.com/300x200';
        const isHot = (() => {
          const v = raw[fieldMap.hotKey];
          if (v === undefined || v === null || v === '') return !!defaultIsHot;
          if (typeof v === 'string') return ['true','1','yes','y'].includes(v.toLowerCase());
          return !!v;
        })();
        const category = raw[fieldMap.categoryKey] || raw.category || defaultCategory || '';
        const createdAt = raw.createdAt || new Date().toISOString();
        const id = raw.id || `vid-${Date.now()}-${idx}`;
        const obj = { id, title, description, sourceUrl: url, pointsCost, thumbnailUrl, isHot, category, createdAt };
        if (!obj.sourceUrl || !obj.title) {
          issues.push({ index: idx, error: `缺少必填字段: ${!obj.title ? 'title ' : ''}${!obj.sourceUrl ? 'sourceUrl' : ''}` });
        }
        return obj;
      });
      const valid = normalized.filter(n => !!n.sourceUrl && !!n.title);
      setReadyItems(valid);
      setPrecheckResult({ total: normalized.length, validCount: valid.length, invalidCount: normalized.length - valid.length, issues: issues.slice(0, 20) });
      Alert.alert('预检查完成', `有效: ${valid.length}, 无效: ${normalized.length - valid.length}`);
    } catch (e) {
      console.error('预检查错误:', e);
      Alert.alert('错误', '预检查失败，请检查输入与映射');
    }
  };

  const handleImportVideos = async () => {
    try {
      setImportLoading(true);
      let itemsToImport = readyItems;
      if (!itemsToImport || itemsToImport.length === 0) {
        runPrecheck();
        itemsToImport = readyItems;
      }
      if (!itemsToImport || itemsToImport.length === 0) {
        Alert.alert('提示', '当前没有可导入的有效视频');
        return;
      }

      const importedIds = [];
      if (USE_FAKE_MODE) {
        const existingIds = new Set((localStore.videos || []).map(v => v.id));
        itemsToImport.forEach(v => {
          let id = v.id;
          while (existingIds.has(id)) {
            id = `${id}-${Math.floor(Math.random() * 1000)}`;
          }
          existingIds.add(id);
          localStore.videos.push({ ...v, id });
          importedIds.push(id);
        });
        setVideos([...(localStore.videos || [])]);
        setActiveTab('videos');
        setImportLogs(prev => [{ id: `log-${Date.now()}`, mode: 'local', count: itemsToImport.length, ids: importedIds, time: new Date().toISOString() }, ...prev]);
        Alert.alert('成功', `已导入 ${itemsToImport.length} 个视频到本地存储`);
      } else {
        for (const v of itemsToImport) {
          const ref = await addDoc(collection(db, 'videos'), {
            title: v.title,
            description: v.description,
            pointsCost: v.pointsCost,
            thumbnailUrl: v.thumbnailUrl,
            sourceUrl: v.sourceUrl,
            createdAt: v.createdAt,
            isHot: v.isHot,
            category: v.category || ''
          });
          importedIds.push(ref.id);
        }
        await loadVideos();
        setActiveTab('videos');
        setImportLogs(prev => [{ id: `log-${Date.now()}`, mode: 'cloud', count: itemsToImport.length, ids: importedIds, time: new Date().toISOString() }, ...prev]);
        Alert.alert('成功', `已导入 ${itemsToImport.length} 个视频到云端 Firestore`);
      }
    } catch (error) {
      console.error('导入视频错误:', error);
      Alert.alert('错误', '导入失败，请稍后重试');
    } finally {
      setImportLoading(false);
    }
  };

  const rollbackImport = async (log) => {
    try {
      if (!log || !Array.isArray(log.ids) || log.ids.length === 0) return;
      if (USE_FAKE_MODE) {
        localStore.videos = (localStore.videos || []).filter(v => !log.ids.includes(v.id));
        setVideos([...(localStore.videos || [])]);
        Alert.alert('已回滚', `移除 ${log.ids.length} 个本地视频`);
      } else {
        for (const id of log.ids) {
          await deleteDoc(doc(db, 'videos', id));
        }
        await loadVideos();
        Alert.alert('已回滚', `删除 ${log.ids.length} 个云端视频`);
      }
      setImportLogs(prev => prev.filter(l => l.id !== log.id));
      setActiveTab('videos');
    } catch (e) {
      console.error('回滚错误:', e);
      Alert.alert('错误', '回滚失败');
    }
  };

  const renderPendingUserItem = ({ item }) => (
    <View style={styles.userCard}>
      <View style={styles.userInfo}>
        <Text style={styles.username}>{item.username}</Text>
        <Text style={styles.email}>{item.email}</Text>
        <Text style={styles.createdAt}>注册时间: {new Date(item.createdAt).toLocaleString()}</Text>
      </View>
      <View style={styles.actionButtons}>
        <TouchableOpacity 
          style={[styles.actionButton, styles.approveButton]}
          onPress={() => handleApproveUser(item.id)}
        >
          <Text style={styles.actionButtonText}>激活</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.actionButton, styles.rejectButton]}
          onPress={() => handleRejectUser(item.id)}
        >
          <Text style={styles.actionButtonText}>拒绝</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderUserItem = ({ item }) => (
    <View style={styles.userCard}>
      <View style={styles.userInfo}>
        <Text style={styles.username}>{item.username}</Text>
        <Text style={styles.email}>{item.email}</Text>
        <View style={styles.userStatus}>
          <Text style={styles.pointsText}>积分: {item.points || 0}</Text>
          <Text style={[
            styles.statusText, 
            item.isActive ? styles.activeStatus : styles.inactiveStatus
          ]}>
            {item.isActive ? '已激活' : '未激活'}
          </Text>
        </View>
      </View>
      <TouchableOpacity 
        style={[styles.actionButton, styles.addPointsButton]}
        onPress={() => openAddPointsModal(item)}
      >
        <Text style={styles.actionButtonText}>充值积分</Text>
      </TouchableOpacity>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4a90e2" />
        <Text style={styles.loadingText}>加载中...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>管理后台</Text>
        <TouchableOpacity 
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <MaterialIcons name="logout" size={24} color="#666" />
        </TouchableOpacity>
      </View>

      <View style={styles.tabContainer}>
        <TouchableOpacity 
          style={[
            styles.tabButton, 
            activeTab === 'pending' && styles.activeTabButton
          ]}
          onPress={() => setActiveTab('pending')}
        >
          <Text style={[
            styles.tabButtonText,
            activeTab === 'pending' && styles.activeTabButtonText
          ]}>
            待审核用户 ({pendingUsers.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[
            styles.tabButton, 
            activeTab === 'all' && styles.activeTabButton
          ]}
          onPress={() => setActiveTab('all')}
        >
          <Text style={[
            styles.tabButtonText,
            activeTab === 'all' && styles.activeTabButtonText
          ]}>
            所有用户 ({users.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[
            styles.tabButton, 
            activeTab === 'videos' && styles.activeTabButton
          ]}
          onPress={() => setActiveTab('videos')}
        >
          <Text style={[
            styles.tabButtonText,
            activeTab === 'videos' && styles.activeTabButtonText
          ]}>
            视频管理 ({videos.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[
            styles.tabButton, 
            activeTab === 'import' && styles.activeTabButton
          ]}
          onPress={() => setActiveTab('import')}
        >
          <Text style={[
            styles.tabButtonText,
            activeTab === 'import' && styles.activeTabButtonText
          ]}>
            导入工具
          </Text>
        </TouchableOpacity>
      </View>
      
      {activeTab === 'pending' ? (
        pendingUsers.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="person-off" size={60} color="#ccc" />
            <Text style={styles.emptyText}>暂无待审核用户</Text>
          </View>
        ) : (
          <FlatList
            data={pendingUsers}
            renderItem={renderPendingUserItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.userList}
          />
        )
      ) : activeTab === 'all' ? (
        <FlatList
          data={users}
          renderItem={renderUserItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.userList}
        />
      ) : activeTab === 'videos' ? (
        videosLoading ? (
          <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#4a90e2" /><Text style={styles.loadingText}>加载视频库...</Text></View>
        ) : videos.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialIcons name="videocam-off" size={60} color="#ccc" />
            <Text style={styles.emptyText}>暂无视频</Text>
          </View>
        ) : (
          <FlatList
            data={videos}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.userList}
            renderItem={({ item }) => (
              <View style={styles.videoAdminCard}>
                <View style={styles.videoAdminInfo}>
                  <Text style={styles.videoAdminTitle}>{item.title}</Text>
                  <Text style={styles.videoAdminSub}>积分: {item.pointsCost || 0}</Text>
                  <Text style={styles.videoAdminSub}>状态: {item.isHot ? '热门推荐' : '普通影片'}</Text>
                </View>
                <TouchableOpacity 
                  style={[styles.actionButton, item.isHot ? styles.rejectButton : styles.approveButton]}
                  onPress={() => toggleHot(item)}
                >
                  <Text style={styles.actionButtonText}>{item.isHot ? '取消热门' : '设为热门'}</Text>
                </TouchableOpacity>
              </View>
            )}
          />
        )
      ) : (
        <ScrollView style={styles.importContainer}>
          <Text style={styles.importHint}>支持：粘贴 JSON 或上传 JSON/CSV 文件。对象或数组均可，亦支持包含 videos 字段。</Text>
          <Text style={styles.importHint}>必填字段：title 与视频地址（sourceUrl/videoUrl/url）。可选：description、pointsCost、thumbnailUrl、isHot、category。</Text>
          <Text style={styles.importHint}>当前模式：{USE_FAKE_MODE ? '本地假数据（写入内存）' : '云端 Firestore（写入数据库）'}</Text>

          {Platform.OS === 'web' && (
            <View style={styles.webFileRow}>
              <input type="file" accept=".json,.csv,.txt" onChange={onWebFileSelect} />
              <Text style={styles.webFileName}>{selectedFileName || '未选择文件'}</Text>
            </View>
          )}

          <Text style={styles.importSectionTitle}>粘贴或编辑数据</Text>
          <TextInput
            style={styles.importTextArea}
            multiline
            placeholder="粘贴 JSON 或 CSV 文本..."
            value={importText}
            onChangeText={setImportText}
          />

          <Text style={styles.importSectionTitle}>字段映射</Text>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>标题字段</Text><TextInput style={styles.mapInput} value={fieldMap.titleKey} onChangeText={(v)=>setFieldMap({...fieldMap,titleKey:v||'title'})} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>描述字段</Text><TextInput style={styles.mapInput} value={fieldMap.descKey} onChangeText={(v)=>setFieldMap({...fieldMap,descKey:v||'description'})} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>积分字段</Text><TextInput style={styles.mapInput} value={fieldMap.pointsKey} onChangeText={(v)=>setFieldMap({...fieldMap,pointsKey:v||'pointsCost'})} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>封面字段</Text><TextInput style={styles.mapInput} value={fieldMap.thumbKey} onChangeText={(v)=>setFieldMap({...fieldMap,thumbKey:v||'thumbnailUrl'})} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>视频地址字段</Text><TextInput style={styles.mapInput} value={fieldMap.urlKey} onChangeText={(v)=>setFieldMap({...fieldMap,urlKey:v||'sourceUrl'})} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>热门字段</Text><TextInput style={styles.mapInput} value={fieldMap.hotKey} onChangeText={(v)=>setFieldMap({...fieldMap,hotKey:v||'isHot'})} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>分类字段</Text><TextInput style={styles.mapInput} value={fieldMap.categoryKey} onChangeText={(v)=>setFieldMap({...fieldMap,categoryKey:v||'category'})} /></View>

          <Text style={styles.importSectionTitle}>批量默认设置</Text>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>默认积分</Text><TextInput style={styles.mapInput} value={defaultPoints} keyboardType="number-pad" onChangeText={setDefaultPoints} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>默认封面</Text><TextInput style={styles.mapInput} value={defaultThumbnail} onChangeText={setDefaultThumbnail} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>默认热门</Text><TextInput style={styles.mapInput} value={defaultIsHot ? 'true' : 'false'} onChangeText={(v)=>setDefaultIsHot(['true','1','yes','y'].includes((v||'').toLowerCase()))} /></View>
          <View style={styles.mapRow}><Text style={styles.mapLabel}>默认分类</Text><TextInput style={styles.mapInput} value={defaultCategory} onChangeText={setDefaultCategory} /></View>

          <View style={styles.actionButtons}>
            <TouchableOpacity style={[styles.actionButton, styles.approveButton]} onPress={runPrecheck} disabled={importLoading}>
              <Text style={styles.actionButtonText}>{importLoading ? '检查中...' : '预检查并生成报告'}</Text>
            </TouchableOpacity>
          </View>

          {readyItems.length > 0 && (
            <View style={styles.sampleContainer}>
              <Text style={styles.importSectionTitle}>抽样预览与确认</Text>
              <View style={styles.mapRow}>
                <Text style={styles.mapLabel}>预览前 N 条</Text>
                <TextInput style={styles.mapInput} value={importSampleCount} keyboardType="number-pad" onChangeText={setImportSampleCount} />
              </View>
              {readyItems.slice(0, Math.max(1, Math.min(50, Number(importSampleCount) || 5))).map((it, i) => (
                <View key={i} style={styles.sampleItem}>
                  <Text style={styles.sampleTitle}>{i + 1}. {it.title}</Text>
                  <Text style={styles.sampleMeta}>URL: {it.sourceUrl}</Text>
                  <Text style={styles.sampleMeta}>积分: {it.pointsCost} | 热门: {it.isHot ? '是' : '否'} | 分类: {it.category || '-'}</Text>
                </View>
              ))}
              <View style={styles.actionButtons}>
                <TouchableOpacity style={[styles.actionButton, styles.approveButton]} onPress={() => setMappingConfirmed(true)}>
                  <Text style={styles.actionButtonText}>{mappingConfirmed ? '已确认字段匹配' : '确认字段匹配'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {precheckResult && (
            <View style={styles.importReportContainer}>
              <Text style={styles.importHint}>总计: {precheckResult.total}，有效: {precheckResult.validCount}，无效: {precheckResult.invalidCount}</Text>
              {precheckResult.issues && precheckResult.issues.length > 0 && (
                <View>
                  <Text style={styles.importHint}>问题示例（最多20条）:</Text>
                  {precheckResult.issues.map((iss, i) => (
                    <Text key={i} style={styles.issueText}>#{iss.index + 1} - {iss.error}</Text>
                  ))}
                </View>
              )}
            </View>
          )}

          <View style={styles.actionButtons}>
            <TouchableOpacity 
              style={[styles.actionButton, styles.approveButton]}
              onPress={startImportBatch}
              disabled={importLoading || (readyItems?.length || 0) === 0 || !mappingConfirmed || importState.isRunning}
            >
              <Text style={styles.actionButtonText}>{importState.isRunning ? '导入进行中...' : `开始批量导入 (${readyItems.length} 项)`}</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.actionButton, styles.rejectButton]}
              onPress={() => { setImportText(''); setPrecheckResult(null); setReadyItems([]); setSelectedFileName(''); setMappingConfirmed(false); setImportState({ isRunning:false, currentIndex:0, total:0, aborted:false }); }}
              disabled={importLoading || importState.isRunning}
            >
              <Text style={styles.actionButtonText}>清空输入</Text>
            </TouchableOpacity>
          </View>

          {importState.total > 0 && (
            <View style={styles.progressContainer}>
              <Text style={styles.importHint}>进度：{importState.currentIndex}/{importState.total}</Text>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${Math.floor((importState.currentIndex / importState.total) * 100)}%` }]} />
              </View>
              <View style={styles.actionButtons}>
                <TouchableOpacity style={[styles.actionButton, styles.rejectButton]} onPress={abortImport} disabled={!importState.isRunning}>
                  <Text style={styles.actionButtonText}>中断导入</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionButton, styles.approveButton]} onPress={resumeImport} disabled={importState.isRunning || importState.total === 0}>
                  <Text style={styles.actionButtonText}>继续导入</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {importLogs.length > 0 && (
            <View style={styles.importLogsContainer}>
              <Text style={styles.importSectionTitle}>导入日志（可回滚）</Text>
              {importLogs.map((log) => (
                <View key={log.id} style={styles.logItem}>
                  <Text style={styles.logText}>[{log.mode}] {new Date(log.time).toLocaleString()} - {log.count} 项</Text>
                  <TouchableOpacity style={[styles.actionButton, styles.rejectButton]} onPress={() => rollbackImport(log)}>
                    <Text style={styles.actionButtonText}>回滚</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      {/* 充值积分弹窗 */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>为用户充值积分</Text>
            <Text style={styles.modalSubtitle}>
              用户: {selectedUser?.username}
            </Text>
            <Text style={styles.modalSubtitle}>
              当前积分: {selectedUser?.points || 0}
            </Text>
            
            <TextInput
              style={styles.pointsInput}
              placeholder="输入充值积分数量"
              keyboardType="number-pad"
              value={pointsToAdd}
              onChangeText={setPointsToAdd}
            />
            
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalButton, styles.confirmButton]}
                onPress={handleAddPoints}
              >
                <Text style={styles.confirmButtonText}>确认充值</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  logoutButton: {
    padding: 5,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    marginBottom: 10,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTabButton: {
    borderBottomColor: '#4a90e2',
  },
  tabButtonText: {
    fontSize: 14,
    color: '#666',
  },
  activeTabButtonText: {
    color: '#4a90e2',
    fontWeight: 'bold',
  },
  userList: {
    padding: 10,
  },
  userCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 15,
    padding: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 3,
  },
  userInfo: {
    marginBottom: 10,
  },
  username: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  email: {
    fontSize: 14,
    color: '#666',
    marginTop: 5,
  },
  createdAt: {
    fontSize: 12,
    color: '#999',
    marginTop: 5,
  },
  userStatus: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  pointsText: {
    fontSize: 14,
    color: '#666',
  },
  statusText: {
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
  },
  activeStatus: {
    backgroundColor: '#e6f7ee',
    color: '#28a745',
  },
  inactiveStatus: {
    backgroundColor: '#fff3cd',
    color: '#ffc107',
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  actionButton: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 5,
    marginLeft: 10,
  },
  approveButton: {
    backgroundColor: '#28a745',
  },
  rejectButton: {
    backgroundColor: '#dc3545',
  },
  addPointsButton: {
    backgroundColor: '#4a90e2',
    alignSelf: 'flex-end',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    marginTop: 10,
    fontSize: 16,
    color: '#999',
  },
  importContainer: {
    padding: 15,
  },
  webFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  webFileName: {
    fontSize: 13,
    color: '#666',
    marginLeft: 10,
  },
  importHint: {
    fontSize: 13,
    color: '#666',
    marginBottom: 6,
  },
  importSectionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 10,
    marginBottom: 6,
  },
  importTextArea: {
    height: 180,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    backgroundColor: '#fff',
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  mapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  mapLabel: {
    width: 100,
    fontSize: 13,
    color: '#555',
  },
  mapInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    paddingHorizontal: 10,
    height: 36,
    backgroundColor: '#fff',
  },
  importReportContainer: {
    paddingVertical: 8,
  },
  issueText: {
    fontSize: 12,
    color: '#a33',
    marginBottom: 4,
  },
  importLogsContainer: {
    marginTop: 12,
  },
  sampleContainer: {
    marginTop: 12,
  },
  sampleItem: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#eee',
  },
  sampleTitle: {
    fontSize: 14,
    color: '#222',
    marginBottom: 4,
  },
  sampleMeta: {
    fontSize: 12,
    color: '#666',
  },
  progressContainer: {
    marginTop: 12,
  },
  progressBarBg: {
    height: 10,
    backgroundColor: '#eee',
    borderRadius: 6,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressBarFill: {
    height: 10,
    backgroundColor: '#4CAF50',
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#eee',
  },
  logText: {
    fontSize: 13,
    color: '#333',
  },
  videoAdminCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  videoAdminInfo: {
    flexShrink: 1,
    paddingRight: 10,
  },
  videoAdminTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  videoAdminSub: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    width: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  pointsInput: {
    height: 50,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginVertical: 15,
    paddingHorizontal: 15,
    fontSize: 16,
    backgroundColor: '#fafafa',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  modalButton: {
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 5,
    flex: 1,
    marginHorizontal: 5,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#f1f1f1',
  },
  confirmButton: {
    backgroundColor: '#4a90e2',
  },
  cancelButtonText: {
    color: '#666',
    fontWeight: 'bold',
  },
  confirmButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default AdminScreen;