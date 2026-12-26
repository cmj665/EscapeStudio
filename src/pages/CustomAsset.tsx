import { useState } from "react";
import { Button, Checkbox, Form, Input, InputNumber, Modal, Select } from "antd";
import { uid } from "../domain/projects";
import type { Asset } from "../domain/types";

type Values = NonNullable<Asset["geometry"]> & Asset["defaultBounds"] & {
  name: string;
  category: string;
  interactive: boolean;
  container: boolean;
};

const shapes = { box: "长方体", cylinder: "圆柱体", sphere: "球体" };
const materials = { wood: "木材", metal: "金属", plastic: "塑料" };
const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export function CustomAsset({ onSave }: { onSave: (asset: Asset) => void }) {
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<Values>();
  const save = (values: Values) => {
    const { width, height, depth, shape, color, material, pickup } = values;
    const defaultBounds = { width, height, depth };
    onSave({
      id: uid(),
      name: values.name.trim(),
      category: values.category,
      geometry: { shape, color, material, pickup },
      fallbackGeometry: shape,
      defaultBounds,
      preview: { box: "▣", cylinder: "◉", sphere: "●" }[shape],
      description: shapes[shape] + " · " + materials[material],
      interaction: values.interactive ? "inspect" : "none",
      canContain: values.container,
      collision: true,
      license: "项目自有",
      source: "自定义",
      defaultSlots: values.container ? [{
        id: uid(), name: "内部", position: { x: 0, y: 0, z: 0 },
        bounds: { width: width * .9, height: height * .9, depth: depth * .9 },
        capacity: 10, allowNested: true, initialState: "closed",
      }] : undefined,
    });
    setOpen(false);
  };

  return <>
    <Button block onClick={() => { form.resetFields(); setOpen(true); }}>＋ 自定义物件</Button>
    <Modal title="自定义物件" open={open} forceRender onCancel={() => setOpen(false)}
      okText="保存到素材库" onOk={() => form.submit()}>
      <Form form={form} layout="vertical" onFinish={save} initialValues={{
        category: "装饰", shape: "box", material: "wood", color: "#b18c67",
        width: 1, height: 1, depth: 1, pickup: false, interactive: true, container: false,
      }}>
        <Form.Item name="name" label="物件名称" rules={[{ required: true, whitespace: true, message: "请填写物件名称" }]}>
          <Input maxLength={80}/>
        </Form.Item>
        <div className="property-grid">
          <Form.Item name="category" label="类别">
            <Select options={["家具","机关","线索","建筑","装饰"].map(value => ({ value }))}/>
          </Form.Item>
          <Form.Item name="shape" label="基础形状"><Select options={options(shapes)}/></Form.Item>
          <Form.Item name="material" label="材质"><Select options={options(materials)}/></Form.Item>
          <Form.Item name="color" label="颜色"><Input type="color"/></Form.Item>
        </div>
        <div style={{display: "flex", gap: 12}}>
          {(["width","depth","height"] as const).map((key, i) =>
            <Form.Item key={key} name={key} label={["长 X（米）","宽 Z（米）","高 Y（米）"][i]}
              rules={[{ required: true, type: "number", min: .01, message: "请输入至少 0.01 米" }]}>
              <InputNumber step={.1} min={.01} style={{width: "100%"}}/>
            </Form.Item>)}
        </div>
        <div style={{display: "flex", gap: 16}}>
          <Form.Item name="pickup" valuePropName="checked"><Checkbox>可拾取</Checkbox></Form.Item>
          <Form.Item name="interactive" valuePropName="checked"><Checkbox>可交互</Checkbox></Form.Item>
          <Form.Item name="container" valuePropName="checked"><Checkbox>可容纳物品</Checkbox></Form.Item>
        </div>
      </Form>
    </Modal>
  </>;
}
